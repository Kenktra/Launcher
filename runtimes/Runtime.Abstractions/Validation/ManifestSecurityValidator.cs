using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Runtime.Abstractions.Models;

namespace Runtime.Abstractions.Validation;

public static partial class ManifestSecurityValidator
{
    private static readonly char[] ForbiddenShellChars = [';', '&', '|', '`', '$', '<', '>', '\r', '\n', '\0'];

    private static readonly IReadOnlySet<string> AllowedRootProperties = new HashSet<string>(StringComparer.Ordinal)
    {
        "$schema", "$id", "manifestVersion", "gameId", "name", "version", "developer",
        "description", "minLauncherVersion", "saveDataRelativePath", "targets"
    };

    private static readonly IReadOnlySet<string> AllowedTargetProperties = new HashSet<string>(StringComparer.Ordinal)
    {
        "platform", "architecture", "runtime", "entryPoint", "arguments",
        "workingDirectory", "archiveSha256", "archiveSizeBytes", "files", "dependencies"
    };

    [GeneratedRegex(@"^[a-z0-9][a-z0-9-_]{2,63}$", RegexOptions.CultureInvariant)]
    private static partial Regex GameIdRegex();

    [GeneratedRegex(@"^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$", RegexOptions.CultureInvariant)]
    private static partial Regex SemVerRegex();

    [GeneratedRegex(@"^\d+\.\d+\.\d+$", RegexOptions.CultureInvariant)]
    private static partial Regex StrictSemVerRegex();

    [GeneratedRegex(@"^[A-Fa-f0-9]{64}$", RegexOptions.CultureInvariant)]
    private static partial Regex Sha256Regex();

    [GeneratedRegex(@"^[A-Za-z0-9_./ -]+$", RegexOptions.CultureInvariant)]
    private static partial Regex SafeRelativeCharsRegex();

    public static RuntimeValidationResult ParseAndValidateJson(string rawJson, out GameManifest? manifest)
    {
        manifest = null;
        if (string.IsNullOrWhiteSpace(rawJson))
        {
            return RuntimeValidationResult.Invalid("MANIFEST_EMPTY", "Le manifeste JSON est vide.");
        }

        var errors = new List<string>();
        try
        {
            using var doc = JsonDocument.Parse(rawJson);
            if (doc.RootElement.ValueKind != JsonValueKind.Object)
            {
                return RuntimeValidationResult.Invalid("MANIFEST_NOT_OBJECT", "La racine du manifeste doit être un objet JSON.");
            }

            foreach (var prop in doc.RootElement.EnumerateObject())
            {
                if (!AllowedRootProperties.Contains(prop.Name))
                {
                    errors.Add($"Propriété racine non autorisée dans le manifeste : '{prop.Name}'.");
                }
            }

            if (doc.RootElement.TryGetProperty("targets", out var targetsEl) && targetsEl.ValueKind == JsonValueKind.Array)
            {
                var idx = 0;
                foreach (var targetEl in targetsEl.EnumerateArray())
                {
                    if (targetEl.ValueKind == JsonValueKind.Object)
                    {
                        foreach (var tProp in targetEl.EnumerateObject())
                        {
                            if (!AllowedTargetProperties.Contains(tProp.Name))
                            {
                                errors.Add($"targets[{idx}] contient une propriété non autorisée : '{tProp.Name}'.");
                            }
                        }
                    }
                    idx++;
                }
            }

            manifest = JsonSerializer.Deserialize<GameManifest>(rawJson, new JsonSerializerOptions
            {
                PropertyNameCaseInsensitive = false
            });
        }
        catch (JsonException ex)
        {
            return RuntimeValidationResult.Invalid("MANIFEST_JSON_INVALID", $"JSON invalide : {ex.Message}");
        }

        if (manifest is null)
        {
            return RuntimeValidationResult.Invalid("MANIFEST_NULL", "Impossible de désérialiser le manifeste.");
        }

        var semanticResult = Validate(manifest);
        errors.AddRange(semanticResult.Errors);

        return errors.Count == 0
            ? RuntimeValidationResult.Valid()
            : new RuntimeValidationResult(false, errors, semanticResult.ErrorCode ?? "MANIFEST_SCHEMA_VIOLATION");
    }

    public static RuntimeValidationResult Validate(GameManifest manifest)
    {
        ArgumentNullException.ThrowIfNull(manifest);
        var errors = new List<string>();
        string? primaryCode = null;

        void AddError(string code, string message)
        {
            primaryCode ??= code;
            errors.Add(message);
        }

        if (manifest.ManifestVersion != 1)
        {
            AddError("INVALID_MANIFEST_VERSION", $"manifestVersion doit valoir exactement 1 (reçu : {manifest.ManifestVersion}).");
        }

        if (string.IsNullOrWhiteSpace(manifest.GameId) || !GameIdRegex().IsMatch(manifest.GameId))
        {
            AddError("INVALID_GAME_ID", $"gameId '{manifest.GameId}' invalide (attendu : ^[a-z0-9][a-z0-9-_]{{2,63}}$).");
        }

        if (string.IsNullOrWhiteSpace(manifest.Name) || manifest.Name.Length is < 2 or > 120)
        {
            AddError("INVALID_NAME", "name doit contenir entre 2 et 120 caractères.");
        }

        if (string.IsNullOrWhiteSpace(manifest.Version) || !SemVerRegex().IsMatch(manifest.Version))
        {
            AddError("INVALID_VERSION", $"version '{manifest.Version}' doit respecter SemVer (ex: 1.0.0).");
        }

        if (string.IsNullOrWhiteSpace(manifest.Developer) || manifest.Developer.Length is < 2 or > 120)
        {
            AddError("INVALID_DEVELOPER", "developer doit contenir entre 2 et 120 caractères.");
        }

        if (manifest.Description is { Length: > 2000 })
        {
            AddError("INVALID_DESCRIPTION", "description ne peut pas dépasser 2000 caractères.");
        }

        if (manifest.MinLauncherVersion is not null && !StrictSemVerRegex().IsMatch(manifest.MinLauncherVersion))
        {
            AddError("INVALID_MIN_LAUNCHER_VERSION", "minLauncherVersion doit respecter le format X.Y.Z.");
        }

        if (manifest.SaveDataRelativePath is not null && !IsSafeRelativePath(manifest.SaveDataRelativePath, allowSpaces: false, out var savePathReason))
        {
            AddError("PATH_TRAVERSAL_DETECTED", $"saveDataRelativePath refusé : {savePathReason}");
        }

        if (manifest.Targets is null || manifest.Targets.Count == 0)
        {
            AddError("EMPTY_TARGETS", "Le manifeste doit déclarer au moins une cible dans targets.");
            return new RuntimeValidationResult(false, errors, primaryCode);
        }

        for (var i = 0; i < manifest.Targets.Count; i++)
        {
            var t = manifest.Targets[i];
            var prefix = $"targets[{i}]";

            if (!RuntimeConstants.SupportedPlatforms.Contains(t.Platform))
            {
                AddError("INVALID_PLATFORM", $"{prefix}.platform '{t.Platform}' non supporté.");
            }

            if (t.Architecture is not null && !RuntimeConstants.SupportedArchitectures.Contains(t.Architecture))
            {
                AddError("INVALID_ARCHITECTURE", $"{prefix}.architecture '{t.Architecture}' non supportée.");
            }

            if (!RuntimeConstants.SupportedRuntimes.Contains(t.Runtime))
            {
                AddError("INVALID_RUNTIME", $"{prefix}.runtime '{t.Runtime}' non supporté.");
            }

            if (ContainsShellMetacharacters(t.EntryPoint))
            {
                AddError("SHELL_INJECTION_DETECTED", $"{prefix}.entryPoint contient des métacaractères shell interdits.");
            }

            if (!IsSafeRelativePath(t.EntryPoint, allowSpaces: true, out var entryReason))
            {
                AddError("PATH_TRAVERSAL_DETECTED", $"{prefix}.entryPoint refusé : {entryReason}");
            }

            if (t.WorkingDirectory is not null && !IsSafeRelativePath(t.WorkingDirectory, allowSpaces: false, out var wdReason))
            {
                AddError("PATH_TRAVERSAL_DETECTED", $"{prefix}.workingDirectory refusé : {wdReason}");
            }

            if (t.Arguments is not null)
            {
                if (t.Arguments.Count > 16)
                {
                    AddError("TOO_MANY_ARGUMENTS", $"{prefix}.arguments dépasse la limite de 16 arguments.");
                }

                for (var a = 0; a < t.Arguments.Count; a++)
                {
                    var arg = t.Arguments[a];
                    if (string.IsNullOrEmpty(arg) || arg.Length > 128)
                    {
                        AddError("INVALID_ARGUMENT_LENGTH", $"{prefix}.arguments[{a}] doit faire entre 1 et 128 caractères.");
                    }

                    if (ContainsShellMetacharacters(arg))
                    {
                        AddError("SHELL_INJECTION_DETECTED", $"{prefix}.arguments[{a}] contient un métacaractère d'injection shell interdit.");
                    }
                }
            }

            if (t.ArchiveSha256 is not null && !IsValidSha256(t.ArchiveSha256))
            {
                AddError("INVALID_SHA256", $"{prefix}.archiveSha256 doit être une empreinte hexadécimale SHA-256 de 64 caractères.");
            }

            if (t.ArchiveSizeBytes is <= 0)
            {
                AddError("INVALID_ARCHIVE_SIZE", $"{prefix}.archiveSizeBytes doit être strictement positif.");
            }

            if (t.Files is not null)
            {
                for (var f = 0; f < t.Files.Count; f++)
                {
                    var file = t.Files[f];
                    if (!IsSafeRelativePath(file.RelativePath, allowSpaces: true, out var fileReason))
                    {
                        AddError("PATH_TRAVERSAL_DETECTED", $"{prefix}.files[{f}].relativePath refusé : {fileReason}");
                    }

                    if (file.SizeBytes < 0)
                    {
                        AddError("INVALID_FILE_SIZE", $"{prefix}.files[{f}].sizeBytes ne peut pas être négatif.");
                    }

                    if (!IsValidSha256(file.Sha256))
                    {
                        AddError("INVALID_SHA256", $"{prefix}.files[{f}].sha256 est invalide.");
                    }
                }
            }
        }

        return errors.Count == 0
            ? RuntimeValidationResult.Valid()
            : new RuntimeValidationResult(false, errors, primaryCode);
    }

    public static bool ContainsShellMetacharacters(string? value) =>
        !string.IsNullOrEmpty(value) && value.IndexOfAny(ForbiddenShellChars) >= 0;

    public static bool IsValidSha256(string? sha256) =>
        !string.IsNullOrWhiteSpace(sha256) && Sha256Regex().IsMatch(sha256);

    public static bool IsSafeRelativePath(string? path, bool allowSpaces, out string reason)
    {
        if (string.IsNullOrWhiteSpace(path))
        {
            reason = "chemin vide.";
            return false;
        }

        if (path.Length > 260)
        {
            reason = "chemin supérieur à 260 caractères.";
            return false;
        }

        if (path.Contains(':'))
        {
            reason = "caractère ':' (lecteur Windows / schéma URI) interdit.";
            return false;
        }

        if (path.Contains('\\'))
        {
            reason = "antislash Windows '\\' interdit (utiliser '/' relatif uniquement).";
            return false;
        }

        if (path.StartsWith('/') || Path.IsPathRooted(path))
        {
            reason = "chemin absolu interdit.";
            return false;
        }

        var segments = path.Split('/');
        if (segments.Any(seg => seg is ".." or "." or ""))
        {
            reason = "traversée de répertoire ('..' ou segment vide) détectée.";
            return false;
        }

        if (!allowSpaces && path.Contains(' '))
        {
            reason = "espaces non autorisés dans ce chemin.";
            return false;
        }

        if (!SafeRelativeCharsRegex().IsMatch(path))
        {
            reason = "caractères spéciaux non autorisés dans le chemin.";
            return false;
        }

        reason = string.Empty;
        return true;
    }

    public static string ResolveConfinedPath(string baseDirectory, string relativePath)
    {
        if (!IsSafeRelativePath(relativePath, allowSpaces: true, out var reason))
        {
            throw new InvalidOperationException($"Chemin non sécurisé '{relativePath}' : {reason}");
        }

        var fullBase = Path.GetFullPath(baseDirectory);
        if (!fullBase.EndsWith(Path.DirectorySeparatorChar))
        {
            fullBase += Path.DirectorySeparatorChar;
        }

        var normalizedRelative = relativePath.Replace('/', Path.DirectorySeparatorChar);
        var combined = Path.GetFullPath(Path.Combine(fullBase, normalizedRelative));

        if (!combined.StartsWith(fullBase, StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException($"Évasion du bac à sable détectée pour '{relativePath}'.");
        }

        return combined;
    }

    public static async Task<RuntimeValidationResult> VerifyInstalledFilesIntegrityAsync(
        ManifestTarget target,
        string installDirectory,
        CancellationToken ct = default)
    {
        if (!Directory.Exists(installDirectory))
        {
            return RuntimeValidationResult.Invalid("INSTALL_DIR_MISSING", $"Le dossier d'installation '{installDirectory}' est introuvable.");
        }

        string entryFullPath;
        try
        {
            entryFullPath = ResolveConfinedPath(installDirectory, target.EntryPoint);
        }
        catch (InvalidOperationException ex)
        {
            return RuntimeValidationResult.Invalid("PATH_TRAVERSAL_DETECTED", ex.Message);
        }

        if (!File.Exists(entryFullPath) && !Directory.Exists(entryFullPath))
        {
            return RuntimeValidationResult.Invalid("ENTRYPOINT_MISSING", $"Point d'entrée introuvable : '{target.EntryPoint}'.");
        }

        if (target.Files is { Count: > 0 })
        {
            foreach (var fileEntry in target.Files)
            {
                ct.ThrowIfCancellationRequested();
                string filePath;
                try
                {
                    filePath = ResolveConfinedPath(installDirectory, fileEntry.RelativePath);
                }
                catch (InvalidOperationException ex)
                {
                    return RuntimeValidationResult.Invalid("PATH_TRAVERSAL_DETECTED", ex.Message);
                }

                if (!File.Exists(filePath))
                {
                    return RuntimeValidationResult.Invalid("FILE_MISSING", $"Fichier requis manquant : '{fileEntry.RelativePath}'.");
                }

                var info = new FileInfo(filePath);
                if (info.Length != fileEntry.SizeBytes)
                {
                    return RuntimeValidationResult.Invalid(
                        "FILE_SIZE_MISMATCH",
                        $"Taille incohérente pour '{fileEntry.RelativePath}' (attendu {fileEntry.SizeBytes} octets, observé {info.Length}).");
                }

                await using var stream = new FileStream(filePath, FileMode.Open, FileAccess.Read, FileShare.Read, 65536, useAsync: true);
                var actualBytes = await SHA256.HashDataAsync(stream, ct).ConfigureAwait(false);
                var expectedBytes = Convert.FromHexString(fileEntry.Sha256);

                if (!CryptographicOperations.FixedTimeEquals(actualBytes, expectedBytes))
                {
                    var actualHex = Convert.ToHexString(actualBytes).ToLowerInvariant();
                    return RuntimeValidationResult.Invalid(
                        "SEC_HASH_MISMATCH",
                        $"Échec de vérification SHA-256 pour '{fileEntry.RelativePath}' (attendu {fileEntry.Sha256.ToLowerInvariant()}, calculé {actualHex}).");
                }
            }
        }

        return RuntimeValidationResult.Valid();
    }

    public static string ComputeUtf8Sha256Hex(string content)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(content));
        return Convert.ToHexString(bytes).ToLowerInvariant();
    }
}
