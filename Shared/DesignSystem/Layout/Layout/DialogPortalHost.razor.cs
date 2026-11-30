using System;
using System.Threading.Tasks;
using Material.Web.Services;
using Microsoft.AspNetCore.Components;

namespace Shared.Layout;

public partial class DialogPortalHost : ComponentBase, IDisposable
{
    [Inject] private DialogPortalService Portal { get; set; } = default!;

    protected override void OnInitialized()
    {
        Portal.RegisterHost();
        Portal.Changed += OnPortalChanged;
    }

    private async void OnPortalChanged()
    {
        try
        {
            await InvokeAsync(StateHasChanged);
        }
        catch (ObjectDisposedException)
        {
        }
    }

    public void Dispose()
    {
        Portal.Changed -= OnPortalChanged;
        Portal.UnregisterHost();
    }
}