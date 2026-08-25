/**
 * The ambient wash that sits behind every page.
 *
 * Three blurred orbs on long, offset drift cycles, under a grain layer. The
 * grain is not texture for its own sake — a 700px gradient at 8-bit depth
 * bands visibly, and noise is what breaks the bands up.
 *
 * Fixed, `pointer-events: none`, and behind everything at z-index -1, so it
 * can never intercept a click or affect layout.
 */
export function Ambient() {
  return (
    <div className="ambient" aria-hidden>
      <div className="ambient-orb ambient-orb--1" />
      <div className="ambient-orb ambient-orb--2" />
      <div className="ambient-orb ambient-orb--3" />
      <div className="ambient-grain" />
    </div>
  );
}
