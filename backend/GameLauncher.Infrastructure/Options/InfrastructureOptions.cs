namespace GameLauncher.Infrastructure.Options;

public sealed class JwtOptions
{
    public const string SectionName = "Jwt";

    public string Issuer { get; set; } = "GameLauncher.Api";
    public string Audience { get; set; } = "GameLauncher.Clients";
    public string SecretKey { get; set; } = string.Empty;
    public int AccessTokenExpirationMinutes { get; set; } = 60;
    public int RefreshTokenExpirationDays { get; set; } = 14;
}

public sealed class S3Options
{
    public const string SectionName = "S3";

    public string Endpoint { get; set; } = "http://127.0.0.1:9000";
    public string? ServiceUrl { get; set; }
    public string AccessKey { get; set; } = string.Empty;
    public string SecretKey { get; set; } = string.Empty;
    public string BucketName { get; set; } = "gamelauncher-assets";
    public string Region { get; set; } = "us-east-1";
    public bool ForcePathStyle { get; set; } = true;
    public bool UseHttp { get; set; } = true;
    public bool UseLocalFallback { get; set; }
    public bool AllowAutoFallback { get; set; } = true;
    public string? LocalCacheDirectory { get; set; }

    public string ResolvedServiceUrl =>
        !string.IsNullOrWhiteSpace(ServiceUrl) ? ServiceUrl : Endpoint;
}

public sealed class RateLimitingOptions
{
    public const string SectionName = "RateLimiting";

    public int AuthPermitLimit { get; set; } = 60;
    public int AuthWindowSeconds { get; set; } = 60;
}

public sealed class SeedingOptions
{
    public const string SectionName = "Seeding";

    public bool RunOnStartup { get; set; } = true;
}
