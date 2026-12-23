global using static SharedKernel.ValueObjects.EnvironmentVariables;
global using System.Linq;
global using System.Linq.Expressions;

using static SharedKernel.Options.S3Options;
using static SharedKernel.Options.OpenAiOptions;
using static SharedKernel.Options.GoogleOptions;
using System.Text;
#if FEATURE_BIOMETRICS || FEATURE_VISION
using Biometrics.Processor;
#endif
#if FEATURE_FFMPEG
using FFmpegProcessor;
#endif
#if FEATURE_CHAT
using Chat.Web;
#endif
#if FEATURE_MARKDOWN
using Markdown.Web;
#endif
#if FEATURE_CAMERA_STREAMER
using CameraStreamer.Web;
#endif
using System.Text.Json.Serialization;

using Domain.Interfaces;
using Aspire.Qdrant.Client;

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Components.Authorization;
using SharedKernel.Authorization;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.AI;
using OpenAI;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Localization;
using Microsoft.AspNetCore.Localization;
using Microsoft.SemanticKernel.Connectors.Qdrant;

using Qdrant.Client;
using Qdrant.Client.Grpc;

using SharedKernel.ValueObjects;

using Shared;
using SkiaSharp;
using Shared.Services;
using Web.UI.Components;
using Web.UI.Services;
using Web.UI.Services.Ingestion;
using Smart.Web;
using SharedKernel.Abstractions;
using Domain.Entities;
using Web.UI.Endpoints;
#if FEATURE_MAP
using Map;
#endif
#if FEATURE_QRDESIGNER
using Socratic.QrDesigner;
using System.Security.Claims;

#endif
#if FEATURE_RECEIPTPRINTER || FEATURE_POS || FEATURE_COMMERCE
using Socratic.ReceiptPrinter;
#endif

using static Shared.Helpers.FileHelper;

Console.OutputEncoding = Encoding.UTF8;

WebApplicationBuilder builder = WebApplication.CreateBuilder(args);
builder.AddServiceDefaults();

MinIOUrl = builder.Configuration[MINIO_URL] ?? MinIOUrl;

builder.Services.AddRazorComponents()
                .AddInteractiveServerComponents().AddHubOptions(o => o.MaximumReceiveMessageSize = 100_000_000)
                .AddInteractiveWebAssemblyComponents()
                .AddAuthenticationStateSerialization(options => options.SerializeAllClaims = true);

builder.Services.AddSignalR(options =>
{
    options.EnableDetailedErrors = true;
});

// Register Feature Modules explicitly for AOT-safe dynamic micro-frontend routing and services
foreach (var module in new Domain.Interfaces.IFeatureModule[] {
#if FEATURE_LANDING
    new Socratic.Landing.LandingFeatureModule(),
#endif
#if FEATURE_POS
    new Socratic.PointOfSale.PointOfSaleFeatureModule(),
#endif
#if FEATURE_COMMERCE
    new Socratic.Commerce.CommerceFeatureModule(),
#endif
#if FEATURE_CHAT
    new Socratic.Chat.ChatFeatureModule(),
#endif
#if FEATURE_VISION
    new Socratic.Vision.VisionFeatureModule(),
#endif
#if FEATURE_CHECKOUT
    new Socratic.Checkout.CheckoutFeatureModule(),
#endif
#if FEATURE_ORDERS
    new Socratic.Orders.OrdersFeatureModule(),
#endif
#if FEATURE_ORGANIZATION
    new Socratic.Organization.OrganizationFeatureModule(),
#endif
#if FEATURE_IDENTITY
    new Socratic.Identity.IdentityFeatureModule(),
#endif
#if FEATURE_MAP
    new Socratic.Map.MapFeatureModule(),
#endif
#if FEATURE_QRDESIGNER
    new Socratic.QrDesigner.QrDesignerFeatureModule(),
#endif
#if FEATURE_FLOORDESIGNER
    new Socratic.FloorDesigner.FloorDesignerFeatureModule(),
#endif
})
{
    Domain.Interfaces.FeatureRegistry.Register(module);
}
builder.Services.AddRegisteredFeatureServices(builder.Configuration);

#region AI
try
{
    // 1. Google AI / Gemini configuration (Priority)
    var googleApiKey = builder.Configuration[GOOGLE_API_KEY]
        ?? builder.Configuration["GOOGLE_API_KEY"];

    var googleModel = builder.Configuration[GOOGLE_MODEL]
        ?? builder.Configuration["GOOGLE_MODEL"];

    var googleEmbeddingModel = builder.Configuration[GOOGLE_EMBEDDING_MODEL]
        ?? builder.Configuration["GOOGLE_EMBEDDING_MODEL"]
        ?? "text-embedding-004";

    var googleEndpoint = builder.Configuration[GOOGLE_ENDPOINT]
        ?? builder.Configuration["GOOGLE_ENDPOINT"];

    if (!string.IsNullOrEmpty(googleApiKey) && !string.IsNullOrEmpty(googleModel) && !string.IsNullOrEmpty(googleEndpoint))
    {
        var endpoint = new Uri(googleEndpoint);
        var openAiClient = new OpenAIClient(new System.ClientModel.ApiKeyCredential(googleApiKey), new OpenAIClientOptions { Endpoint = endpoint });
        var chatClient = new global::Chat.Services.GoogleChatClient(openAiClient.GetChatClient(googleModel), googleModel, endpoint);
        builder.Services.AddSingleton<IChatClient>(chatClient);

        var embeddingGenerator = openAiClient.GetEmbeddingClient(googleEmbeddingModel).AsIEmbeddingGenerator();
        builder.Services.AddSingleton<IEmbeddingGenerator<string, Embedding<float>>>(embeddingGenerator);
        Console.WriteLine($"[AI Init] Google initialized with chat model '{googleModel}' and embedding model '{googleEmbeddingModel}'.");
    }
    else
    {
        // 2. OpenAI / Fallback configuration
        var openAiConnection = builder.Configuration[OPENAI_CONNECTION];
        var key = openAiConnection?.Split(';').FirstOrDefault(s => s.StartsWith("Key=", StringComparison.OrdinalIgnoreCase))?.Split('=')[1];
        var endpointStr = openAiConnection?.Split(';').FirstOrDefault(s => s.StartsWith("Endpoint=", StringComparison.OrdinalIgnoreCase))?.Split('=')[1];

        if (!string.IsNullOrEmpty(key) && !string.IsNullOrEmpty(endpointStr))
        {
            var endpoint = new Uri(endpointStr);

            if (endpoint.Host.Contains("models.inference.ai.azure.com", StringComparison.OrdinalIgnoreCase) ||
                endpoint.Host.Contains("api.openai.com", StringComparison.OrdinalIgnoreCase) ||
                endpoint.Host.Contains("googleapis.com", StringComparison.OrdinalIgnoreCase) ||
                !endpoint.Host.Contains("openai.azure.com", StringComparison.OrdinalIgnoreCase))
            {
                var openAiClient = new OpenAIClient(new System.ClientModel.ApiKeyCredential(key), new OpenAIClientOptions { Endpoint = endpoint });
                var chatClient = new Web.UI.Services.OpenAiInferenceChatClient(openAiClient.GetChatClient("gpt-4o-mini"));
                builder.Services.AddSingleton<IChatClient>(chatClient);

                var embeddingGenerator = openAiClient.GetEmbeddingClient("text-embedding-3-small").AsIEmbeddingGenerator();
                builder.Services.AddSingleton<IEmbeddingGenerator<string, Embedding<float>>>(embeddingGenerator);
            }
            else
            {
                var openai = builder.AddAzureOpenAIClient(OPENAI_CONNECTION, s =>
                {
                    s.Key = key;
                    s.Endpoint = endpoint;
                });
                openai.AddChatClient("gpt-4o-mini").UseFunctionInvocation();
                openai.AddEmbeddingGenerator("text-embedding-3-small");
            }
        }
    }

    builder.AddQdrantClient();
}
catch (Exception ex)
{
    Console.WriteLine($"[AI Init] AI/Qdrant initialization skipped: {ex.Message}");
}

builder.Services.AddQdrantCollection<Guid, IngestedChunk>("data-chatapp-chunks");
builder.Services.AddQdrantCollection<Guid, IngestedDocument>("data-chatapp-documents");
builder.Services.AddScoped<DataIngestor>();
#if FEATURE_BIOMETRICS || FEATURE_VISION
builder.Services.AddScoped<Domain.Interfaces.Biometrics.IFaceIdService, FaceIdService>();
builder.Services.AddBiometricProcessorServices();
builder.Services.AddScoped<Domain.Interfaces.Biometrics.ISupportSessionProvider, SupportSessionProvider>();
#endif

#if FEATURE_FFMPEG
builder.Services.AddFFmpegProcessorServices();
#endif

#if FEATURE_CHAT && FEATURE_MARKDOWN
builder.Services.AddSingleton<SemanticSearch>();
builder.Services.AddSingleton<ISemanticSearch>(sp => sp.GetRequiredService<SemanticSearch>());
#endif
#endregion

#if FEATURE_MAP
builder.Services.AddMapServices();
#endif

builder.Services.AddHttpContextAccessor();
builder.Services.AddCascadingAuthenticationState();
builder.Services.AddScoped<AuthenticationStateProvider, RevalidatingAuthenticationStateProvider>();
builder.Services.AddScoped<ISettingsManager, Web.UI.Services.ServerSettingsManager>();
builder.Services.AddScoped<Material.Web.Services.DialogPortalService>();
builder.Services.AddScoped<Infrastructure.Gateways.Identity.IPasskeyService, Infrastructure.Gateways.Identity.PasskeyService>();
builder.Services.AddScoped<Infrastructure.Gateways.Identity.IExternalAuthBrowser, Infrastructure.Gateways.Identity.DefaultExternalAuthBrowser>();
builder.Services.AddScoped<Domain.Interfaces.Identity.IUserAccountGateway, Infrastructure.Gateways.Identity.UserAccountGateway>();
builder.Services.AddScoped<Infrastructure.Gateways.Identity.UserAccountGateway>();
builder.Services.AddScoped<Domain.State.ICartStore, Infrastructure.State.CartStore>();
builder.Services.AddSingleton<Domain.Interfaces.Hardware.ICameraStreamerUiProvider, CameraStreamer.Web.CameraStreamerUiProvider>();
#if FEATURE_MARKDOWN
builder.Services.AddMarkdownServices();
#endif
builder.Services.AddSmartWebServices();
#if FEATURE_QRDESIGNER
builder.Services.AddQrDesignerServices();
#endif
#if FEATURE_RECEIPTPRINTER || FEATURE_POS || FEATURE_COMMERCE
builder.Services.AddReceiptPrinterServices();
builder.Services.AddScoped<Domain.Interfaces.Hardware.IPosPinPadService, Infrastructure.Gateways.Hardware.MockPosPinPadService>();
builder.Services.AddScoped<Domain.Interfaces.Hardware.ICashAcceptorService, Infrastructure.Gateways.Hardware.MockCashAcceptorService>();
#endif
#if FEATURE_CAMERA_STREAMER
builder.Services.AddCameraStreamer();
#endif

// Server overrides
#if FEATURE_CHAT
builder.Services.AddScoped<Chat.Abstractions.IChatService, Web.UI.Services.ServerChatService>();
#endif
builder.Services.AddScoped<Domain.Interfaces.Pages.IDetectorService, Web.UI.Services.ServerDetectorService>();
builder.Services.AddLocalization().AddScoped<IStringLocalizer, StringLocalizer>();


builder.AddAuthentication();
builder.Services.AddAuthorization();
builder.Services.AddSingleton<IAuthorizationPolicyProvider, PermissionPolicyProvider>();
builder.Services.AddSingleton<IAuthorizationHandler, PermissionAuthorizationHandler>();


builder.Services.AddGrpcClients(builder.Configuration);
builder.Services.AddSingleton<IFormFactor, WebFormFactor>();

builder.Services.AddHttpClient();

builder.Services.ConfigureHttpJsonOptions(options =>
{
    options.SerializerOptions.TypeInfoResolverChain.Insert(0, Shared.Serialization.AotJsonContext.Default);
});

builder.Services.AddLocalization();
builder.Services.Configure<RequestLocalizationOptions>(options =>
{
    var supportedCultures = new[] { "ru-RU", "ru", "uz-Latn-UZ", "uz", "en-US", "en" };
    options.SetDefaultCulture("ru-RU")
           .AddSupportedCultures(supportedCultures)
           .AddSupportedUICultures(supportedCultures);
});

builder.Services.Configure<Microsoft.AspNetCore.Builder.ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = Microsoft.AspNetCore.HttpOverrides.ForwardedHeaders.XForwardedFor
                             | Microsoft.AspNetCore.HttpOverrides.ForwardedHeaders.XForwardedProto;
    options.ForwardLimit = 2;
#pragma warning disable CS0618
    options.KnownNetworks.Add(new Microsoft.AspNetCore.HttpOverrides.IPNetwork(System.Net.IPAddress.Parse("10.244.0.0"), 16));
#pragma warning restore CS0618
});

WebApplication app = builder.Build();

app.UseForwardedHeaders();

app.MapDefaultEndpoints();

app.MapProtomapsTileEndpoints();
#if FEATURE_BIOMETRICS || FEATURE_VISION
app.MapFaceIdEndpoints();
app.MapDetectorEndpoints();
#endif
app.MapAuthEndpoints();


if (app.Environment.IsDevelopment())
{
    app.UseWebAssemblyDebugging();
}
else
{
    app.UseExceptionHandler("/Error");
    app.UseHsts();
}

var supportedCultures = new[] { "ru-RU", "ru", "uz-Latn-UZ", "uz", "en-US", "en" };
var localizationOptions = new RequestLocalizationOptions()
    .SetDefaultCulture("ru-RU")
    .AddSupportedCultures(supportedCultures)
    .AddSupportedUICultures(supportedCultures);
app.UseRequestLocalization(localizationOptions);

app.UseAntiforgery();
app.UseAuthentication();

if (app.Environment.IsDevelopment())
{
    app.Use(async (context, next) =>
    {
        if (context.User.Identity?.IsAuthenticated != true)
        {
            var identity = new System.Security.Claims.ClaimsIdentity(
            [
                new Claim("OrganizationId", "24082024-0000-0000-0000-000000000000"),
                new Claim("UserId", "9b5273f7-218e-433b-bb39-fb4b1b9bc9cc"),
                new Claim("RoleId", "6e789daf-3b35-4052-9370-9a67d880e4ce"),
                new Claim("Permission", "1098654101708")
            ], "StandaloneAuth");
            context.User = new System.Security.Claims.ClaimsPrincipal(identity);
        }
        await next();
    });
}

app.UseAuthorization();

// Native OAuth bridge: when Chrome Custom Tabs / ASWebAuthenticationSession hits HTTPS callback with state=native:...,
// redirect immediately to the custom scheme so WebAuthenticator completes and closes the system browser.
app.Use(async (context, next) =>
{
    if (context.Request.Path.Equals("/signin-google-callback", StringComparison.OrdinalIgnoreCase) ||
        context.Request.Path.Equals("/signin-telegram-callback", StringComparison.OrdinalIgnoreCase))
    {
        var state = context.Request.Query["state"].ToString();
        if (state.StartsWith("native:", StringComparison.Ordinal))
        {
            var provider = context.Request.Path.Equals("/signin-google-callback", StringComparison.OrdinalIgnoreCase)
                ? "google"
                : "telegram";
            var cleanState = state["native:".Length..];
            var queryBuilder = new System.Text.StringBuilder("socratic://auth?provider=").Append(provider);
            foreach (var kv in context.Request.Query)
            {
                var value = kv.Key.Equals("state", StringComparison.OrdinalIgnoreCase) ? cleanState : kv.Value.ToString();
                queryBuilder.Append('&')
                    .Append(Uri.EscapeDataString(kv.Key))
                    .Append('=')
                    .Append(Uri.EscapeDataString(value));
            }
            context.Response.Redirect(queryBuilder.ToString());
            return;
        }
    }

    if (HttpMethods.IsGet(context.Request.Method)
        && !context.Request.Path.StartsWithSegments("/player")
        && !context.Request.Path.StartsWithSegments("/api")
        && !context.Request.Path.StartsWithSegments("/_framework")
        && !context.Request.Path.StartsWithSegments("/_content"))
    {
        var startParam = context.Request.Query["tgWebAppStartParam"].FirstOrDefault()
            ?? context.Request.Query["startapp"].FirstOrDefault();

        if (!string.IsNullOrWhiteSpace(startParam) && startParam.StartsWith("p_", StringComparison.Ordinal))
        {
            var shortcode = startParam[2..];
            var orig = Uri.EscapeDataString($"https://www.instagram.com/p/{shortcode}/");
            context.Response.Redirect($"/player?orig={orig}", permanent: false);
            return;
        }
    }

    await next();
});

app.MapStaticAssets();
app.MapRazorComponents<App>()
    .AddInteractiveServerRenderMode()
    .AddInteractiveWebAssemblyRenderMode()
    .AddAdditionalAssemblies([
        typeof(Web.UI.Client._Imports).Assembly,
        typeof(Shared._Imports).Assembly,
        .. Domain.Interfaces.FeatureRegistry.GetFeatureAssemblies()
    ]);

app.MapHub<Web.UI.Hubs.RemoteSupportHub>("/hubs/remotesupport");
#if FEATURE_CHAT
app.MapHub<Web.UI.Hubs.ChatHub>("/hubs/chat");
#endif
app.MapHub<Web.UI.Hubs.DetectorHub>("/hubs/detector");

app.MapGet("/api/culture/set", (string culture, string? redirectUri, HttpContext httpContext) =>
{
    if (!string.IsNullOrWhiteSpace(culture))
    {
        httpContext.Response.Cookies.Append(
            CookieRequestCultureProvider.DefaultCookieName,
            CookieRequestCultureProvider.MakeCookieValue(new RequestCulture(culture)),
            new CookieOptions { Expires = DateTimeOffset.UtcNow.AddYears(1), IsEssential = true, SameSite = SameSiteMode.Lax });
    }
    return Results.LocalRedirect(string.IsNullOrWhiteSpace(redirectUri) ? "/" : redirectUri);
}).DisableAntiforgery();

app.MapSeoEndpoints();
#if FEATURE_FFMPEG
app.MapStreamingEndpoints();
#endif
app.MapDocsEndpoints();

// Digital Asset Links (Android Passkeys & App Links) and Apple App Site Association (iOS/macOS WebCredentials)
app.MapGet("/.well-known/assetlinks.json", (IConfiguration config) =>
{
    var packageName = config["Auth:AndroidPackageName"] ?? "uz.socratic.app";
    var debugFingerprint = "65:F1:23:59:99:BC:67:66:55:C7:2D:72:BE:D4:9D:52:8D:B0:8E:A6:AA:08:D6:8A:FF:83:DD:6D:16:B2:AA:F9";
    var releaseFingerprint = config["Auth:AndroidSha256"];

    var fingerprintsArray = new System.Text.Json.Nodes.JsonArray();
    if (!string.IsNullOrWhiteSpace(releaseFingerprint))
    {
        fingerprintsArray.Add((System.Text.Json.Nodes.JsonNode?)releaseFingerprint);
    }
    fingerprintsArray.Add((System.Text.Json.Nodes.JsonNode?)debugFingerprint);

    var payload = new System.Text.Json.Nodes.JsonArray(
        (System.Text.Json.Nodes.JsonNode)new System.Text.Json.Nodes.JsonObject
        {
            ["relation"] = new System.Text.Json.Nodes.JsonArray(
                (System.Text.Json.Nodes.JsonNode?)"delegate_permission/common.handle_all_urls",
                (System.Text.Json.Nodes.JsonNode?)"delegate_permission/common.get_login_creds"
            ),
            ["target"] = new System.Text.Json.Nodes.JsonObject
            {
                ["namespace"] = "android_app",
                ["package_name"] = packageName,
                ["sha256_cert_fingerprints"] = fingerprintsArray
            }
        }
    );

    return Results.Content(payload.ToJsonString(), "application/json");
});

app.MapGet("/.well-known/apple-app-site-association", (IConfiguration config) =>
{
    var appleAppId = config["Auth:AppleAppId"] ?? "TEAM_ID.uz.socratic.app";
    var payload = new System.Text.Json.Nodes.JsonObject
    {
        ["applinks"] = new System.Text.Json.Nodes.JsonObject
        {
            ["details"] = new System.Text.Json.Nodes.JsonArray(
                (System.Text.Json.Nodes.JsonNode)new System.Text.Json.Nodes.JsonObject
                {
                    ["appIDs"] = new System.Text.Json.Nodes.JsonArray((System.Text.Json.Nodes.JsonNode?)appleAppId),
                    ["components"] = new System.Text.Json.Nodes.JsonArray(
                        (System.Text.Json.Nodes.JsonNode)new System.Text.Json.Nodes.JsonObject { ["path"] = "/signin-google-callback" },
                        (System.Text.Json.Nodes.JsonNode)new System.Text.Json.Nodes.JsonObject { ["path"] = "/signin-telegram-callback" }
                    )
                }
            )
        },
        ["webcredentials"] = new System.Text.Json.Nodes.JsonObject
        {
            ["apps"] = new System.Text.Json.Nodes.JsonArray((System.Text.Json.Nodes.JsonNode?)appleAppId)
        }
    };

    return Results.Content(payload.ToJsonString(), "application/json");
});

try
{
    var docsPath = DocsEndpoints.GetDocsRoot(builder.Environment);

    await DataIngestor.IngestDataAsync(
        app.Services,
        new PDFDirectorySource(Path.Combine(builder.Environment.WebRootPath, "Data")),
        new MarkdownDirectorySource(docsPath, searchSubdirectories: true));
}
catch (Exception) { }

app.Run();