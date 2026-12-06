using System;
using Domain.Entities;

namespace Domain.DTOs.Commerce;

/// <summary>
/// Полный результат прохождения UX-модалки товара/услуги (цена, дата/слот, маршрут/адрес, выбранный исполнитель).
/// </summary>
public sealed record ProductExperienceResult(
    Product Product,
    decimal TotalPrice,
    DateTime BookingDate,
    string SlotOrDetails,
    string? DeliveryAddress = null,
    string? PickupLocation = null,
    string? DropoffLocation = null,
    Guid? SelectedMakerRoleId = null);
