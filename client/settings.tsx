import { useSettings } from "@getpaseo/plugin/client";
import { SettingsCard, SettingsSection, SettingsSelect } from "@getpaseo/plugin/client/ui";
import { DEFAULT_INLINE_MAX_HEIGHT, INLINE_MAX_HEIGHTS } from "../shared/scale.ts";
import { imageSettings } from "../shared/settings.ts";

const options = [
  ...INLINE_MAX_HEIGHTS.map((height) => ({ value: String(height), label: `${height.toLocaleString("en-US")} px` })),
  { value: "none", label: "No limit" },
];

export function ImageSettingsScreen() {
  const state = useSettings(imageSettings);
  const current = state.status === "ready" ? state.values.inlineMaxHeight : DEFAULT_INLINE_MAX_HEIGHT;
  const selected = current == null ? "none" : String(current);
  const problem = state.status === "error" || state.status === "invalid" ? state.error : state.saveError;

  return (
    <SettingsSection
      title="Inline preview"
      info="Fit keeps the whole picture in the message. A picture taller than this height shrinks until it fits. Full screen still uses the window."
    >
      <SettingsCard>
        <SettingsSelect
          label="Maximum height"
          hint={`Saved on this device. The default is ${DEFAULT_INLINE_MAX_HEIGHT} px.`}
          error={problem}
          value={selected}
          options={options}
          disabled={state.status !== "ready" || state.saving}
          onValueChange={(value) => {
            if (state.status !== "ready") return;
            if (value === "none") {
              void state.save({ inlineMaxHeight: null }, state.revision);
              return;
            }
            const inlineMaxHeight = INLINE_MAX_HEIGHTS.find((choice) => String(choice) === value);
            if (inlineMaxHeight == null) return;
            void state.save({ inlineMaxHeight }, state.revision);
          }}
        />
      </SettingsCard>
    </SettingsSection>
  );
}
