namespace GameLauncher.Application.DTOs;

public sealed record ApiEnvelope<T>(
    bool Success,
    T Data,
    string? Message = null,
    IReadOnlyList<string>? Errors = null)
{
    public static ApiEnvelope<T> Ok(T data, string? message = null) =>
        new(true, data, message, []);

    public static ApiEnvelope<T?> Fail(string message, params string[] errors) =>
        new(false, default, message, errors.Length > 0 ? errors : [message]);
}

public sealed record PagedResult<T>(
    IReadOnlyList<T> Items,
    int TotalCount,
    int Page,
    int PageSize,
    int TotalPages);
