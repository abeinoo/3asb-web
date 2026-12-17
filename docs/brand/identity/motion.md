# Motion: draft v0.1

## Tokens

| Token | Value | Use |
|---|---|---|
| `motion-duration-fast` | 120 ms | Hover, press, focus |
| `motion-duration-base` | 200 ms | Menus, toasts, tabs |
| `motion-duration-slow` | 320 ms | Dialogs, sheets, page sections |
| `motion-duration-stamp` | 420 ms | The signature stamp moment only |
| `motion-ease-standard` | `cubic-bezier(0.2, 0, 0, 1)` | Default |
| `motion-ease-exit` | `cubic-bezier(0.4, 0, 1, 1)` | Things leaving |
| `motion-ease-stamp` | `cubic-bezier(0.3, 1.4, 0.5, 1)` | Slight overshoot, the "thump" |

## The brand moment: the stamp

This plays when something is **accepted, closed or approved**: a punch-in, a handover, a closed day or an approved request.

1. The seal starts at 130% scale and 0 opacity, slightly above its final position.
2. It drops to 100% over 420 ms with `motion-ease-stamp`, landing with a small overshoot.
3. On landing, a ring ripple (Saffron, 40% opacity) expands 12 px and fades over 200 ms.
4. On mobile, a light haptic tick fires on landing.

```css
@keyframes stamp {
  0%   { transform: scale(1.3) translateY(-6px); opacity: 0; }
  60%  { transform: scale(0.96); opacity: 1; }
  100% { transform: scale(1); }
}
.seal--stamp { animation: stamp 420ms cubic-bezier(0.3, 1.4, 0.5, 1) both; }
@media (prefers-reduced-motion: reduce) {
  .seal--stamp { animation: none; }   /* the seal simply appears; the label still confirms */
}
```

## Rules

- **One brand moment per flow.** The stamp is earned by a completed action. It never plays on page load, hover or scrolling.
- **Elsewhere, motion only explains change.** Expanding, confirming or reordering use the base duration. No fade-and-slide-up on every section, and no hover animation on every card (`frontend-design`: these read as generated).
- **Direction-aware.** Slides and drawers move from the reading-start side: left in LTR, right in RTL. Progress fills follow the reading direction.
- **Reduced motion** replaces movement with an instant state change. Information is never conveyed by motion alone.
- **Performance:** animate `transform` and `opacity` only.
