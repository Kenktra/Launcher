using System.Net;
using System.Security.Cryptography;
using Amazon.Runtime;
using Amazon.S3;
using Amazon.S3.Model;
using GameLauncher.Application.Interfaces;
using GameLauncher.Infrastructure.Options;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace GameLauncher.Infrastructure.Storage;

public sealed class S3ObjectStorageService : IObjectStorageService, IDisposable
{
    private readonly S3Options _options;
    private readonly ILogger<S3ObjectStorageService> _logger;
    private readonly string _cacheRoot;
    private readonly SemaphoreSlim _initLock = new(1, 1);
    private AmazonS3Client? _s3Client;
    private bool _initialized;
    private bool _usingFallback;

    public S3ObjectStorageService(
        IOptions<S3Options> options,
        ILogger<S3ObjectStorageService> logger)
    {
        _options = options.Value;
        _logger = logger;

        _cacheRoot = !string.IsNullOrWhiteSpace(_options.LocalCacheDirectory)
            ? Path.GetFullPath(_options.LocalCacheDirectory)
            : Path.Combine(Path.GetTempPath(), "GameLauncher_ObjectCache", _options.BucketName);

        Directory.CreateDirectory(_cacheRoot);

        if (_options.UseLocalFallback)
        {
            _usingFallback = true;
            _initialized = true;
        }
        else
        {
            var config = new AmazonS3Config
            {
                ServiceURL = _options.ResolvedServiceUrl,
                ForcePathStyle = _options.ForcePathStyle,
                UseHttp = _options.UseHttp,
                AuthenticationRegion = _options.Region,
                Timeout = TimeSpan.FromSeconds(15),
                MaxErrorRetry = 1
            };

            var creds = new BasicAWSCredentials(_options.AccessKey, _options.SecretKey);
            _s3Client = new AmazonS3Client(creds, config);
        }
    }

    public async Task EnsureInitializedAsync(CancellationToken ct = default)
    {
        if (_initialized)
        {
            return;
        }

        await _initLock.WaitAsync(ct);
        try
        {
            if (_initialized)
            {
                return;
            }

            if (_s3Client is null || _options.UseLocalFallback)
            {
                _usingFallback = true;
                _initialized = true;
                return;
            }

            try
            {
                var bucketsResponse = await _s3Client.ListBucketsAsync(ct);
                var exists = bucketsResponse.Buckets?.Any(b =>
                    string.Equals(b.BucketName, _options.BucketName, StringComparison.Ordinal)) == true;

                if (!exists)
                {
                    await _s3Client.PutBucketAsync(new PutBucketRequest
                    {
                        BucketName = _options.BucketName,
                        UseClientRegion = true
                    }, ct);
                    _logger.LogInformation("Bucket S3 '{BucketName}' créé sur {Endpoint}.", _options.BucketName, _options.ResolvedServiceUrl);
                }

                _usingFallback = false;
                _initialized = true;
            }
            catch (Exception ex) when (_options.AllowAutoFallback)
            {
                _logger.LogWarning(ex, "Stockage S3 ({Endpoint}) indisponible, bascule sur le cache disque local '{CacheRoot}'.", _options.ResolvedServiceUrl, _cacheRoot);
                _usingFallback = true;
                _initialized = true;
            }
        }
        finally
        {
            _initLock.Release();
        }
    }

    public async Task<StoredObjectMetadata> UploadAsync(
        string key,
        Stream content,
        string contentType,
        string? sha256 = null,
        CancellationToken ct = default)
    {
        await EnsureInitializedAsync(ct);
        var normalizedKey = NormalizeKey(key);
        var localPath = ResolveLocalCachePath(normalizedKey);
        Directory.CreateDirectory(Path.GetDirectoryName(localPath)!);

        var tempFile = $"{localPath}.{Guid.NewGuid():N}.tmp";
        long sizeBytes;
        string computedSha256;

        await using (var outFile = new FileStream(tempFile, FileMode.Create, FileAccess.Write, FileShare.None, 65536, useAsync: true))
        using (var hasher = IncrementalHash.CreateHash(HashAlgorithmName.SHA256))
        {
            if (content.CanSeek)
            {
                content.Position = 0;
            }

            var buffer = new byte[65536];
            long total = 0;
            int read;
            while ((read = await content.ReadAsync(buffer.AsMemory(0, buffer.Length), ct)) > 0)
            {
                await outFile.WriteAsync(buffer.AsMemory(0, read), ct);
                hasher.AppendData(buffer, 0, read);
                total += read;
            }

            sizeBytes = total;
            computedSha256 = Convert.ToHexString(hasher.GetHashAndReset()).ToLowerInvariant();
        }

        if (!string.IsNullOrWhiteSpace(sha256) &&
            !string.Equals(sha256, computedSha256, StringComparison.OrdinalIgnoreCase))
        {
            File.Delete(tempFile);
            throw new InvalidOperationException($"Incohérence SHA-256 lors de l'upload de '{normalizedKey}' (attendu {sha256}, calculé {computedSha256}).");
        }

        File.Move(tempFile, localPath, overwrite: true);

        if (!_usingFallback && _s3Client is not null)
        {
            await using var uploadStream = new FileStream(localPath, FileMode.Open, FileAccess.Read, FileShare.Read, 65536, useAsync: true);
            var putRequest = new PutObjectRequest
            {
                BucketName = _options.BucketName,
                Key = normalizedKey,
                InputStream = uploadStream,
                ContentType = contentType,
                AutoCloseStream = false
            };
            putRequest.Metadata["x-amz-meta-sha256"] = computedSha256;
            await _s3Client.PutObjectAsync(putRequest, ct);
        }

        return new StoredObjectMetadata(normalizedKey, sizeBytes, contentType, computedSha256);
    }

    public async Task<Stream?> OpenSeekableReadAsync(string key, CancellationToken ct = default)
    {
        await EnsureInitializedAsync(ct);
        var normalizedKey = NormalizeKey(key);
        var localPath = ResolveLocalCachePath(normalizedKey);

        if (!File.Exists(localPath))
        {
            if (_usingFallback || _s3Client is null)
            {
                return null;
            }

            try
            {
                using var response = await _s3Client.GetObjectAsync(new GetObjectRequest
                {
                    BucketName = _options.BucketName,
                    Key = normalizedKey
                }, ct);

                Directory.CreateDirectory(Path.GetDirectoryName(localPath)!);
                var tempPath = $"{localPath}.{Guid.NewGuid():N}.dl";
                await using (var fs = new FileStream(tempPath, FileMode.Create, FileAccess.Write, FileShare.None, 65536, useAsync: true))
                {
                    await response.ResponseStream.CopyToAsync(fs, 65536, ct);
                }
                File.Move(tempPath, localPath, overwrite: true);
            }
            catch (AmazonS3Exception ex) when (ex.StatusCode == HttpStatusCode.NotFound)
            {
                return null;
            }
        }

        return new FileStream(localPath, FileMode.Open, FileAccess.Read, FileShare.Read, 65536, useAsync: true);
    }

    public async Task<bool> ExistsAsync(string key, CancellationToken ct = default)
    {
        await EnsureInitializedAsync(ct);
        var normalizedKey = NormalizeKey(key);
        var localPath = ResolveLocalCachePath(normalizedKey);

        if (_usingFallback || _s3Client is null)
        {
            return File.Exists(localPath);
        }

        try
        {
            await _s3Client.GetObjectMetadataAsync(_options.BucketName, normalizedKey, ct);
            return true;
        }
        catch (AmazonS3Exception ex) when (ex.StatusCode == HttpStatusCode.NotFound)
        {
            return false;
        }
    }

    public async Task DeleteAsync(string key, CancellationToken ct = default)
    {
        await EnsureInitializedAsync(ct);
        var normalizedKey = NormalizeKey(key);
        var localPath = ResolveLocalCachePath(normalizedKey);

        if (File.Exists(localPath))
        {
            try { File.Delete(localPath); } catch { /* ignore file lock in race */ }
        }

        if (!_usingFallback && _s3Client is not null)
        {
            await _s3Client.DeleteObjectAsync(_options.BucketName, normalizedKey, ct);
        }
    }

    public async Task<StorageStatsSnapshot> GetStatsAsync(CancellationToken ct = default)
    {
        await EnsureInitializedAsync(ct);

        if (!_usingFallback && _s3Client is not null)
        {
            try
            {
                var count = 0;
                long totalBytes = 0;
                string? continuationToken = null;

                do
                {
                    var resp = await _s3Client.ListObjectsV2Async(new ListObjectsV2Request
                    {
                        BucketName = _options.BucketName,
                        ContinuationToken = continuationToken
                    }, ct);

                    if (resp.S3Objects is not null)
                    {
                        foreach (var obj in resp.S3Objects)
                        {
                            count++;
                            totalBytes += obj.Size;
                        }
                    }

                    continuationToken = resp.IsTruncated ? resp.NextContinuationToken : null;
                } while (continuationToken is not null);

                return new StorageStatsSnapshot(
                    ProviderMode: "S3 (MinIO Compatible)",
                    Endpoint: _options.ResolvedServiceUrl,
                    BucketName: _options.BucketName,
                    IsHealthy: true,
                    ObjectCount: count,
                    TotalBytes: totalBytes);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Impossible d'interroger les statistiques S3.");
                return new StorageStatsSnapshot(
                    ProviderMode: "S3 (Dégradé)",
                    Endpoint: _options.ResolvedServiceUrl,
                    BucketName: _options.BucketName,
                    IsHealthy: false,
                    ObjectCount: 0,
                    TotalBytes: 0);
            }
        }

        var files = Directory.Exists(_cacheRoot)
            ? Directory.EnumerateFiles(_cacheRoot, "*", SearchOption.AllDirectories)
                .Where(f => !f.EndsWith(".tmp", StringComparison.OrdinalIgnoreCase) && !f.EndsWith(".dl", StringComparison.OrdinalIgnoreCase))
                .Select(f => new FileInfo(f))
                .ToList()
            : [];

        return new StorageStatsSnapshot(
            ProviderMode: "LocalDiskFallback",
            Endpoint: _cacheRoot,
            BucketName: _options.BucketName,
            IsHealthy: true,
            ObjectCount: files.Count,
            TotalBytes: files.Sum(f => f.Length));
    }

    private static string NormalizeKey(string key)
    {
        if (string.IsNullOrWhiteSpace(key))
        {
            throw new ArgumentException("Clé de stockage vide.", nameof(key));
        }

        var normalized = key.Replace('\\', '/').TrimStart('/');
        var segments = normalized.Split('/', StringSplitOptions.RemoveEmptyEntries);
        if (segments.Length == 0 || segments.Any(s => s is "." or ".." || s.Contains(':')))
        {
            throw new InvalidOperationException($"Clé d'objet non sécurisée refusée : '{key}'.");
        }

        return string.Join('/', segments);
    }

    private string ResolveLocalCachePath(string normalizedKey)
    {
        var fullRoot = Path.GetFullPath(_cacheRoot);
        if (!fullRoot.EndsWith(Path.DirectorySeparatorChar))
        {
            fullRoot += Path.DirectorySeparatorChar;
        }

        var relativeOsPath = normalizedKey.Replace('/', Path.DirectorySeparatorChar);
        var combined = Path.GetFullPath(Path.Combine(fullRoot, relativeOsPath));
        if (!combined.StartsWith(fullRoot, StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException("Traversée de répertoire hors du cache de stockage détectée.");
        }

        return combined;
    }

    public void Dispose()
    {
        _s3Client?.Dispose();
        _initLock.Dispose();
    }
}
