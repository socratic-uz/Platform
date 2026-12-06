using System;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Components;
using Microsoft.JSInterop;

using Microsoft.Extensions.Localization;
using Assets.Constants;

using AssetConstants = global::Assets.Constants;

namespace Material.Web.Components;

public partial class ColorPicker : ComponentBase
{
        [Inject] public IStringLocalizer L { get; set; } = default!;

    [Parameter] public string? Value { get; set; } = "#6750A4";
    [Parameter] public EventCallback<string?> ValueChanged { get; set; }
    [Parameter] public EventCallback OnReset { get; set; }

    [Parameter] public string? Label { get; set; }
    [Parameter] public string? CssClass { get; set; }
    [Parameter] public string? Style { get; set; }
    [Parameter] public bool Disabled { get; set; } = false;
    [Parameter] public bool Compact { get; set; } = false;
    [Parameter] public bool ShowPresets { get; set; } = true;
    [Parameter] public string[]? CustomPresets { get; set; }

    [Inject] protected IJSRuntime JS { get; set; } = null!;

    protected bool isPaletteOpen = false;
    protected bool isCopied = false;

    protected bool HasValue => !string.IsNullOrWhiteSpace(Value);

    protected string EffectiveLabel => Label ?? (L != null ? L[AssetConstants.Loc.Common.ColorPickerColorSelection] : "Color selection");

    protected string GetPreviewText() => HasValue
        ? string.Format(L != null ? L[AssetConstants.Loc.Common.ColorPickerColorSelected] : "Selected: {0}", NormalizedValue)
        : (L != null ? L[AssetConstants.Loc.Common.ColorPickerColorDefault] : "Color not selected");

    public static Dictionary<string, object> GetSwatchAttributes(string color) => new() { ["style"] = $"background-color: {color};" };

    private static readonly string[] DefaultPresets = new[]
    {
        "#6750A4", // MD3 Primary Purple
        "#00639B", // Ocean Blue
        "#006874", // Cyan / Teal
        "#006D44", // Emerald Green
        "#7E525E", // Dusty Rose
        "#8B5000", // Warm Amber
        "#BA1A1A", // Material Red / Error
        "#1E293B", // Dark Slate
        "#475569", // Medium Slate
        "#64748B", // Cool Gray
        "#F8FAFC", // Pure Light
        "#FFFFFF"  // White
    };

    protected string[] EffectivePresets => CustomPresets is { Length: > 0 } ? CustomPresets : DefaultPresets;

    protected string NormalizedValue => string.IsNullOrWhiteSpace(Value) ? "#6750A4" : (Value.StartsWith("#") ? Value : $"#{Value}");

    protected string HexValue
    {
        get
        {
            var val = NormalizedValue;
            return val.Length == 7 ? val : (val.Length > 7 ? val.Substring(0, 7) : "#6750A4");
        }
    }

    protected string RawHexValue => NormalizedValue.TrimStart('#');

    protected string ContrastIconColor => GetContrastColor(HexValue);

    protected string GetContrastColor(string? hex)
    {
        if (string.IsNullOrWhiteSpace(hex)) return "#ffffff";
        var clean = hex.TrimStart('#');
        if (clean.Length == 6 &&
            int.TryParse(clean[..2], System.Globalization.NumberStyles.HexNumber, null, out var r) &&
            int.TryParse(clean[2..4], System.Globalization.NumberStyles.HexNumber, null, out var g) &&
            int.TryParse(clean[4..6], System.Globalization.NumberStyles.HexNumber, null, out var b))
        {
            var luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0;
            return luminance > 0.62 ? "#111827" : "#ffffff";
        }
        return "#ffffff";
    }

    protected async Task OnNativeColorChanged(ChangeEventArgs e)
    {
        var val = e.Value?.ToString() ?? "#000000";
        await SetValueAsync(val);
    }

    protected async Task OnNativeColorInput(ChangeEventArgs e)
    {
        var val = e.Value?.ToString() ?? "#000000";
        await SetValueAsync(val);
    }

    protected async Task OnHexTextChangedAsync(string? rawText)
    {
        var text = rawText?.Trim() ?? "";
        if (!text.StartsWith("#")) text = $"#{text}";
        if (Regex.IsMatch(text, @"^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$"))
        {
            await SetValueAsync(text);
        }
    }

    protected async Task SelectPreset(string color)
    {
        await SetValueAsync(color);
        isPaletteOpen = false;
    }

    protected async Task SetValueAsync(string? val)
    {
        Value = val;
        await ValueChanged.InvokeAsync(val);
    }

    protected void TogglePalette()
    {
        isPaletteOpen = !isPaletteOpen;
    }

    protected void ClosePalette()
    {
        isPaletteOpen = false;
    }

    protected async Task CopyColorAsync()
    {
        try
        {
            await JS.InvokeVoidAsync("navigator.clipboard.writeText", NormalizedValue);
            isCopied = true;
            StateHasChanged();
            await Task.Delay(1500);
            isCopied = false;
            StateHasChanged();
        }
        catch
        {
            // Clipboard fallback
        }
    }

    public async Task Clear()
    {
        await SetValueAsync(null);
        await OnReset.InvokeAsync();
    }
}
