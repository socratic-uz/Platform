using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Components.Rendering;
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

    private RenderFragment RenderDialogFragment() => builder =>
    {
        var sequence = 0;
        builder.OpenElement(sequence++, "md-dialog");
        builder.AddAttribute(sequence++, "open", Open);
        builder.AddAttribute(sequence++, "type", Type);
        builder.AddAttribute(sequence++, "no-focus-trap", NoFocusTrap);
        builder.AddAttribute(sequence++, "onclose", EventCallback.Factory.Create<EventArgs>(this, HandleClose));
        builder.AddAttribute(sequence++, "oncancel", EventCallback.Factory.Create<EventArgs>(this, HandleCancel));
        if (AdditionalAttributes is not null)
            builder.AddMultipleAttributes(sequence++, AdditionalAttributes);

        builder.OpenComponent<CascadingValue<bool>>(sequence++);
        builder.AddAttribute(sequence++, "Name", "InsideAside");
        builder.AddAttribute(sequence++, "Value", false);
        builder.AddAttribute(sequence++, "IsFixed", true);
        builder.AddAttribute(sequence++, "ChildContent", (RenderFragment)(insideAsideBuilder =>
        {
            var innerSequence = 0;
            insideAsideBuilder.OpenComponent<CascadingValue<bool>>(innerSequence++);
            insideAsideBuilder.AddAttribute(innerSequence++, "Name", "IsPortalRender");
            insideAsideBuilder.AddAttribute(innerSequence++, "Value", false);
            insideAsideBuilder.AddAttribute(innerSequence++, "IsFixed", true);
            insideAsideBuilder.AddAttribute(innerSequence++, "ChildContent", (RenderFragment)(contentBuilder =>
            {
                var contentSequence = 0;
                if (Headline is not null)
                {
                    contentBuilder.OpenElement(contentSequence++, "header");
                    contentBuilder.AddAttribute(contentSequence++, "slot", "headline");
                    contentBuilder.AddContent(contentSequence++, Headline);
                    contentBuilder.CloseElement();
                }
                if (Content is not null)
                {
                    contentBuilder.OpenElement(contentSequence++, "section");
                    contentBuilder.AddAttribute(contentSequence++, "slot", "content");
                    contentBuilder.AddContent(contentSequence++, Content);
                    contentBuilder.CloseElement();
                }
                if (Actions is not null)
                {
                    contentBuilder.OpenElement(contentSequence++, "footer");
                    contentBuilder.AddAttribute(contentSequence++, "slot", "actions");
                    contentBuilder.AddContent(contentSequence++, Actions);
                    contentBuilder.CloseElement();
                }
                contentBuilder.AddContent(contentSequence, ChildContent);
            }));
            insideAsideBuilder.CloseComponent();
        }));
        builder.CloseComponent();
        builder.CloseElement();
    };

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
