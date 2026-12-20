using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Routing;
using Microsoft.AspNetCore.Components.Web;
using Microsoft.AspNetCore.Http;

namespace Web.UI.Components;

public partial class App : ComponentBase
{
    [CascadingParameter]
    private HttpContext? HttpContext { get; set; }

    protected IComponentRenderMode? PageRenderMode =>
        HttpContext?.GetEndpoint()?.Metadata.GetMetadata<ExcludeFromInteractiveRoutingAttribute>() is null
            ? RenderMode.InteractiveAuto
            : null;

    protected string InitialTheme =>
        HttpContext?.Request.Cookies["Theme"]?.ToLowerInvariant() switch
        {
            "light" => "light",
            _ => "dark"
        };
}
