using System;
using System.Linq;
using Google.Protobuf.WellKnownTypes;
using SharedKernel.ValueObjects;
using Ordering.Application.Protos;
using Domain.Entities;

namespace Ordering.Application.Protos;

public partial class OrderDto
{
    public static implicit operator OrderDto(Order entity)
    {
        if (entity == null) return null!;
        var dto = new OrderDto
        {
            Id = entity.Id?.ToString() ?? "",
            OrganizationId = entity.OrganizationId?.ToString() ?? "",
            RoleId = entity.RoleId?.ToString() ?? "",
            PlaceId = entity.PlaceId?.ToString() ?? "",
            CourierRoleId = entity.CourierRoleId?.ToString() ?? "",
            Status = (int)entity.Status,
            PaymentType = (int)entity.PaymentType,
            TotalAmount = (double)entity.TotalAmount,
            RequiresOtp = entity.RequiresOtp,
            OtpToken = entity.OtpToken ?? "",
            PaymentMessage = entity.PaymentMessage ?? "",
            CreatedAt = entity.CreatedAt != DateTime.MinValue ? Timestamp.FromDateTime(entity.CreatedAt.ToUniversalTime()) : null,
            Watch = entity.Watch,
            DeliveryAddress = entity.DeliveryAddress ?? "",
            PickupLocation = entity.PickupLocation ?? "",
            DropoffLocation = entity.DropoffLocation ?? "",
            ResourceId = entity.ResourceId?.ToString() ?? "",
            BookingStart = entity.BookingStart.HasValue ? Timestamp.FromDateTime(entity.BookingStart.Value.ToUniversalTime()) : null,
            BookingEnd = entity.BookingEnd.HasValue ? Timestamp.FromDateTime(entity.BookingEnd.Value.ToUniversalTime()) : null,
            CustomWorkflowState = entity.CustomWorkflowState ?? ""
        };
        if (entity.Assignments is { Count: > 0 })
        {
            dto.Assignments.AddRange(entity.Assignments.Select(a => new OrderAssignmentDto { RoleId = a.RoleId.ToString(), Stage = (int)a.Stage }));
        }
        return dto;
    }

    public static implicit operator Order(OrderDto proto)
    {
        if (proto == null) return null!;
        return new Order
        {
            Id = Guid.TryParse(proto.Id, out var id) ? id : (Guid?)null,
            OrganizationId = Guid.TryParse(proto.OrganizationId, out var orgId) ? orgId : (Guid?)null,
            RoleId = Guid.TryParse(proto.RoleId, out var roleId) ? roleId : (Guid?)null,
            PlaceId = Guid.TryParse(proto.PlaceId, out var placeId) ? placeId : (Guid?)null,
            CourierRoleId = Guid.TryParse(proto.CourierRoleId, out var courierId) ? courierId : (Guid?)null,
            Assignments = proto.Assignments
                .Where(a => Guid.TryParse(a.RoleId, out _))
                .Select(a => (Guid.Parse(a.RoleId), (FulfillmentStage)a.Stage))
                .ToList(),
            Status = (OrderStatus)proto.Status,
            PaymentType = (PaymentMethod)proto.PaymentType,
            TotalAmount = (decimal)proto.TotalAmount,
            RequiresOtp = proto.RequiresOtp,
            OtpToken = proto.OtpToken,
            PaymentMessage = proto.PaymentMessage,
            CreatedAt = proto.CreatedAt?.ToDateTime() ?? DateTime.MinValue,
            Watch = proto.Watch,
            DeliveryAddress = proto.HasDeliveryAddress ? proto.DeliveryAddress : null,
            PickupLocation = proto.HasPickupLocation ? proto.PickupLocation : null,
            DropoffLocation = proto.HasDropoffLocation ? proto.DropoffLocation : null,
            ResourceId = Guid.TryParse(proto.ResourceId, out var resId) ? resId : null,
            BookingStart = proto.BookingStart?.ToDateTime(),
            BookingEnd = proto.BookingEnd?.ToDateTime(),
            CustomWorkflowState = proto.HasCustomWorkflowState ? proto.CustomWorkflowState : null
        };
    }
}
