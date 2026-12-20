using System;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.JSInterop;

namespace Infrastructure.Gateways;

public interface ILiveKitRoomGateway : IAsyncDisposable
{
    ValueTask ConnectAsync(string url, string accessToken, CancellationToken ct = default);
    ValueTask SetMicrophoneEnabledAsync(bool enabled, CancellationToken ct = default);
    ValueTask DisconnectAsync(CancellationToken ct = default);
}

/// <summary>
/// JS-interop gateway for LiveKit WebRTC voice/video rooms inside Blazor Web App / Hybrid.
/// </summary>
public sealed class LiveKitRoomGateway(IJSRuntime jsRuntime) : ILiveKitRoomGateway
{
    private const string ModulePath = "./_content/Assets/js/livekit-bridge.js";
    private IJSObjectReference? _module;

    public async ValueTask ConnectAsync(string url, string accessToken, CancellationToken ct = default)
    {
        var module = await GetModuleAsync(ct).ConfigureAwait(false);
        await module.InvokeVoidAsync("connectRoom", ct, url, accessToken).ConfigureAwait(false);
    }

    public async ValueTask SetMicrophoneEnabledAsync(bool enabled, CancellationToken ct = default)
    {
        if (_module is null) return;
        await _module.InvokeVoidAsync("setMicrophoneEnabled", ct, enabled).ConfigureAwait(false);
    }

    public async ValueTask DisconnectAsync(CancellationToken ct = default)
    {
        if (_module is null) return;
        await _module.InvokeVoidAsync("disconnectRoom", ct).ConfigureAwait(false);
    }

    private async ValueTask<IJSObjectReference> GetModuleAsync(CancellationToken ct)
        => _module ??= await jsRuntime.InvokeAsync<IJSObjectReference>("import", ct, ModulePath).ConfigureAwait(false);

    public async ValueTask DisposeAsync()
    {
        if (_module is not null)
        {
            try
            {
                await _module.InvokeVoidAsync("disconnectRoom").ConfigureAwait(false);
                await _module.DisposeAsync().ConfigureAwait(false);
            }
            catch (JSDisconnectedException)
            {
                // Circuit already disconnected
            }
            _module = null;
        }
    }
}
