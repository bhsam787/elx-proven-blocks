/** Holds the place of a status row (`.pvc-live`) while we look at the live theme. */
export function StatusWait({ icon, text = "Checking your live theme…" }: { icon: "cart" | "package"; text?: string }) {
  return (
    <s-section accessibilityLabel={text}>
      <div className="pvc-live pvc-live--wait">
        <span className="pvc-live__icon" aria-hidden="true">
          <s-icon type={icon} color="subdued" />
        </span>
        <div className="pvc-live__text">
          <s-text color="subdued">{text}</s-text>
        </div>
      </div>
    </s-section>
  );
}
