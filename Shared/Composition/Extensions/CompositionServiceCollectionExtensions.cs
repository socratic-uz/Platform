using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Localization;
using Socratic.Platform.Composition.Services;
using Domain.Interfaces;
using Domain.Interfaces.Pages;
using Socratic.Platform.Layout.Extensions;
using Shared;
using Shared.Services;
using Smart.Web;
#if FEATURE_MAP
using Map;
#endif
#if FEATURE_MARKDOWN
using Markdown.Web;
#endif
#if FEATURE_FFMPEG
using FFmpegProcessor;
#endif
#if FEATURE_BIOMETRICS
using Biometrics.Processor;
#endif

namespace Socratic.Platform.Composition.Extensions
{
    /// <summary>
    /// Centralized service registration and feature module discovery for all platform hosts (Web, MAUI, Desktop).
    /// </summary>
    public static class CompositionServiceCollectionExtensions
    {
        private static bool _featuresRegistered;
        private static readonly object _lock = new();

        /// <summary>
        /// Registers all 13 feature modules in FeatureRegistry.
        /// </summary>
        public static void RegisterFeatureModules()
        {
            if (_featuresRegistered) return;
            lock (_lock)
            {
                if (_featuresRegistered) return;

#if FEATURE_POS
                FeatureRegistry.Register(new Socratic.PointOfSale.PointOfSaleFeatureModule());
#endif
#if FEATURE_COMMERCE
                FeatureRegistry.Register(new Socratic.Commerce.CommerceFeatureModule());
#endif
#if FEATURE_VISION
                FeatureRegistry.Register(new Socratic.Vision.VisionFeatureModule());
#endif
#if FEATURE_CHAT
                FeatureRegistry.Register(new Socratic.Chat.ChatFeatureModule());
#endif
#if FEATURE_LANDING
                FeatureRegistry.Register(new Socratic.Landing.LandingFeatureModule());
#endif
#if FEATURE_CHECKOUT
                FeatureRegistry.Register(new Socratic.Checkout.CheckoutFeatureModule());
#endif
#if FEATURE_ORDERS
                FeatureRegistry.Register(new Socratic.Orders.OrdersFeatureModule());
#endif
#if FEATURE_ORGANIZATION
                FeatureRegistry.Register(new Socratic.Organization.OrganizationFeatureModule());
#endif
#if FEATURE_IDENTITY
                FeatureRegistry.Register(new Socratic.Identity.IdentityFeatureModule());
#endif
#if FEATURE_MAP
                FeatureRegistry.Register(new Socratic.Map.MapFeatureModule());
#endif
#if FEATURE_QRDESIGNER
                FeatureRegistry.Register(new Socratic.QrDesigner.QrDesignerFeatureModule());
#endif
#if FEATURE_FLOORDESIGNER
                FeatureRegistry.Register(new Socratic.FloorDesigner.FloorDesignerFeatureModule());
#endif

                _featuresRegistered = true;
            }
        }

        /// <summary>
        /// Adds all universal composition services, design system components, gRPC clients, and registered features.
        /// </summary>
        public static IServiceCollection AddCompositionServices(this IServiceCollection services, IConfiguration? configuration = null)
        {
            // 1. Register Feature Modules in the dynamic registry
            RegisterFeatureModules();

            // 2. Register UI and Design System services
            services.AddSmartWebServices();
#if FEATURE_MAP
            services.AddMapServices();
#endif
#if FEATURE_MARKDOWN
            services.AddMarkdownServices();
#endif
#if FEATURE_FFMPEG
            services.AddFFmpegProcessorServices();
#endif
#if FEATURE_BIOMETRICS
            services.AddBiometricProcessorServices();
#endif

            // 3. Register Platform & Layout services
            services.AddLayoutServices();
#if FEATURE_CHAT
            services.AddScoped<global::Chat.Abstractions.IChatService, global::Chat.Services.SignalRChatService>();
#endif
            services.AddScoped<IDetectorService, Infrastructure.Gateways.Vision.RemoteDetectorService>();
            services.AddScoped<ISettingsManager, SettingsManager>();
            services.AddScoped<Infrastructure.Gateways.Identity.IPasskeyService, Infrastructure.Gateways.Identity.PasskeyService>();
            services.AddScoped<Infrastructure.Gateways.Identity.IExternalAuthBrowser, Infrastructure.Gateways.Identity.DefaultExternalAuthBrowser>();
            services.AddScoped<Domain.Interfaces.Identity.IUserAccountGateway, Infrastructure.Gateways.Identity.UserAccountGateway>();
            services.AddScoped<Infrastructure.Gateways.Identity.UserAccountGateway>();
            services.AddScoped<Domain.Interfaces.Hardware.IReceiptPrinterService, Infrastructure.Gateways.Receipt.BrowserReceiptPrinterService>();
            services.AddScoped<Domain.Interfaces.Hardware.IPosPinPadService, Infrastructure.Gateways.Hardware.MockPosPinPadService>();
            services.AddScoped<Domain.Interfaces.Hardware.ICashAcceptorService, Infrastructure.Gateways.Hardware.MockCashAcceptorService>();
            services.AddSingleton<Domain.Interfaces.Hardware.ICameraStreamerUiProvider, CameraStreamer.Web.CameraStreamerUiProvider>();
            services.AddScoped<Domain.State.ICartStore, Infrastructure.State.CartStore>();
            services.AddLocalization().AddScoped<IStringLocalizer, StringLocalizer>();

            // 4. gRPC Clients & Auth
            if (configuration != null)
            {
                services.AddGrpcClients(configuration);
            }

            services.AddAuthorizationCore();
            services.AddCascadingAuthenticationState();

            // 5. Universal IHostEnvironment for client-side hosts (WASM / MAUI / Tests)
            services.TryAddSingleton<Microsoft.Extensions.Hosting.IHostEnvironment>(sp =>
            {
                var config = sp.GetService<IConfiguration>();
                var env = config?["ASPNETCORE_ENVIRONMENT"]
                       ?? config?["DOTNET_ENVIRONMENT"]
                       ?? Environments.Development;

                return new SocraticHostEnvironment
                {
                    EnvironmentName = env,
                    ApplicationName = "Socratic"
                };
            });

            // 5. Feature module service extensions
            if (configuration != null)
            {
                services.AddRegisteredFeatureServices(configuration);
            }

            return services;
        }
    }
}
