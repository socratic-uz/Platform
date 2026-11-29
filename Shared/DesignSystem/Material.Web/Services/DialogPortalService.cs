using System;
using System.Collections.Generic;
using Microsoft.AspNetCore.Components;

namespace Material.Web.Services;

/// <summary>
/// Portals modal &amp; popup <see cref="Components.MaterialDialog"/> instances into the primary &lt;aside&gt; landmark,
/// keeping &lt;body&gt; and &lt;main&gt; clean while supporting stacked popup-over-popup dialogs.
/// </summary>
public sealed class DialogPortalService
{
    public sealed record DialogEntry(Guid Id, RenderFragment Fragment, bool IsOpen);

    private readonly List<DialogEntry> _entries = [];

    public bool HasHost { get; private set; }
    public IReadOnlyList<DialogEntry> Entries => _entries;

    public event Action? Changed;

    public void RegisterHost() => HasHost = true;

    public void UnregisterHost()
    {
        HasHost = false;
        _entries.Clear();
    }

    public void Upsert(Guid id, RenderFragment fragment, bool isOpen)
    {
        var idx = _entries.FindIndex(e => e.Id == id);
        if (idx >= 0)
        {
            var prev = _entries[idx];
            _entries[idx] = new DialogEntry(id, fragment, isOpen);
            if (prev.IsOpen || isOpen)
            {
                Changed?.Invoke();
            }
            return;
        }

        _entries.Add(new DialogEntry(id, fragment, isOpen));
        if (isOpen)
        {
            Changed?.Invoke();
        }
    }

    public void Remove(Guid id)
    {
        var idx = _entries.FindIndex(e => e.Id == id);
        if (idx < 0) return;
        var wasOpen = _entries[idx].IsOpen;
        _entries.RemoveAt(idx);
        if (wasOpen)
        {
            Changed?.Invoke();
        }
    }
}
