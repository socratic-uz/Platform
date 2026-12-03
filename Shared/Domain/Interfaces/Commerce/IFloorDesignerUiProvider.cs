using System;
using System.Diagnostics.CodeAnalysis;

namespace Domain.Interfaces.Commerce;

/// <summary>
/// Порт для динамического предоставления компонентов интерактивной схемы рассадки (FloorDesigner).
/// Устраняет прямую зависимость модуля Commerce от реализации FloorDesigner.
/// </summary>
public interface IFloorDesignerUiProvider
{
    /// <summary>
    /// Возвращает тип Razor-компонента интерактивного холста рассадки.
    /// </summary>
    [return: DynamicallyAccessedMembers(DynamicallyAccessedMemberTypes.All)]
    Type? GetCanvasComponentType();

    /// <summary>
    /// Возвращает тип Razor-компонента панели инструментов редактора схемы.
    /// </summary>
    [return: DynamicallyAccessedMembers(DynamicallyAccessedMemberTypes.All)]
    Type? GetToolbarComponentType();
}
