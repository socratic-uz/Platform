using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using Material.Web.Services;
using Microsoft.AspNetCore.Components;

namespace Material.Web.Components;

public partial class MaterialDialog : ComponentBase, IDisposable
{
    private readonly Guid _portalId = Guid.NewGuid();

    [Inject] private DialogPortalService? Portal { get; set; }

    [CascadingParameter(Name = "InsideAside")] public bool IsInsideAside { get; set; }
    [CascadingParameter(Name = "IsPortalRender")] public bool IsPortalRender { get; set; }

    [Parameter] public bool Open { get; set; } = false;
    [Parameter] public string Type { get; set; } = "standard"; // standard, alert
    [Parameter] public bool NoFocusTrap { get; set; } = false;
    [Parameter] public RenderFragment? Headline { get; set; }
    [Parameter] public RenderFragment? Content { get; set; }
    [Parameter] public RenderFragment? Actions { get; set; }
    [Parameter] public RenderFragment? ChildContent { get; set; }
    [Parameter] public string HeadlineClass { get; set; } = "dialog-headline-wrap";
    [Parameter] public string? ContentClass { get; set; }
    [Parameter] public string? ActionsClass { get; set; }
    [Parameter] public EventCallback<EventArgs> OnClose { get; set; }
    [Parameter] public EventCallback<EventArgs> OnCancel { get; set; }
    [Parameter] public EventCallback<bool> OpenChanged { get; set; }
    [Parameter(CaptureUnmatchedValues = true)] public IDictionary<string, object>? AdditionalAttributes { get; set; }

    protected bool IsDocked => AdditionalAttributes != null && AdditionalAttributes.ContainsKey("docked");

    protected bool ShouldPortal =>
        Portal is { HasHost: true } && !IsInsideAside && !IsPortalRender && !IsDocked;

    protected override void OnParametersSet()
    {
        if (ShouldPortal)
        {
            Portal!.Upsert(_portalId, RenderDialogFragment(), Open);
        }
    }

    protected async Task HandleClose(EventArgs e)
    {
        Open = false;
        await OpenChanged.InvokeAsync(false);
        await OnClose.InvokeAsync(e);
    }

    protected async Task HandleCancel(EventArgs e)
    {
        Open = false;
        await OpenChanged.InvokeAsync(false);
        await OnCancel.InvokeAsync(e);
    }

    public void Dispose()
    {
        Portal?.Remove(_portalId);
    }
}
