import type { PluginTheme } from "@getpaseo/plugin";
import { Markdown } from "@getpaseo/plugin/client/ui";
import { View } from "react-native";

/** Assistant text stays in the host markdown renderer. A prompt with a picture keeps a bubble. */
export function TextBlock({ text, role, theme }: { text: string; role: "assistant" | "user"; theme: PluginTheme }) {
  if (role === "assistant") return <Markdown>{text}</Markdown>;
  return (
    <View
      style={{
        alignSelf: "flex-end",
        maxWidth: "100%",
        backgroundColor: theme.colors.surface1,
        borderColor: theme.colors.border,
        borderWidth: 1,
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 8,
      }}
    >
      <Markdown>{text}</Markdown>
    </View>
  );
}
