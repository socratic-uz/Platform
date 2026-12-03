using System;
using System.Linq;
using Google.Protobuf.WellKnownTypes;
using Ordering.Application.Protos;
using Domain.Entities;

namespace Ordering.Application.Protos;

public partial class OrderItemDto
{
    public static implicit operator OrderItemDto(OrderItem entity)
    {
        if (entity == null) return null!;
        var dto = new OrderItemDto
        {
            Id = entity.Id?.ToString() ?? "",
            OrderId = entity.OrderId?.ToString() ?? "",
            ProductId = entity.ProductId?.ToString() ?? "",
            Quantity = entity.Quantity,
            Name = entity.Name ?? "",
            MakerId = entity.MakerId?.ToString() ?? "",
            Status = (int)entity.Status,
            ChangedAt = entity.ChangedAt != DateTime.MinValue ? Timestamp.FromDateTime(entity.ChangedAt.ToUniversalTime()) : null,
            Watch = entity.Watch
        };
        if (entity.Assignments is { Count: > 0 })
        {
            dto.Assignments.AddRange(entity.Assignments.Select(a => new OrderItemAssignmentDto { RoleId = a.RoleId.ToString(), Stage = (int)a.Stage }));
        }
        return dto;
    }

    public static implicit operator OrderItem(OrderItemDto proto)
    {
        if (proto == null) return null!;
        return new OrderItem
        {
            Id = Guid.TryParse(proto.Id, out var id) ? id : (Guid?)null,
            OrderId = Guid.TryParse(proto.OrderId, out var orderId) ? orderId : (Guid?)null,
            ProductId = Guid.TryParse(proto.ProductId, out var productId) ? productId : (Guid?)null,
            Quantity = (int)proto.Quantity,
            Name = proto.Name,
            MakerId = Guid.TryParse(proto.MakerId, out var makerId) ? makerId : (Guid?)null,
            Assignments = proto.Assignments
                .Where(a => Guid.TryParse(a.RoleId, out _))
                .Select(a => (Guid.Parse(a.RoleId), (SharedKernel.ValueObjects.FulfillmentStage)a.Stage))
                .ToList(),
            Status = (SharedKernel.ValueObjects.OrderStatus)proto.Status,
            ChangedAt = proto.ChangedAt?.ToDateTime() ?? DateTime.MinValue,
            Watch = proto.Watch
        };
    }
}
