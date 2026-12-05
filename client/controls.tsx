import type { PluginTheme } from "@getpaseo/plugin";
import { useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

export function ImageControls(props: {
  label: string;
  detail: string | null;
  scaleLabel: string;
  fitActive: boolean;
  actualActive: boolean;
  onStep: (direction: 1 | -1) => void;
  onFit: () => void;
  onActual: () => void;
  onSave: () => void;
  saving: boolean;
  onOpen?: () => void;
  onClose?: () => void;
  theme: PluginTheme;
  compact: boolean;
  disabled: boolean;
}) {
  const { theme, compact, disabled, saving } = props;
  const styles = useMemo(() => createStyles(theme, compact), [theme, compact]);
  const locked = disabled || saving;

  return (
    <View style={styles.bar}>
      <Text style={styles.label} numberOfLines={1}>
        {props.label}
      </Text>
      {props.detail ? <Text style={styles.detail}>{props.detail}</Text> : null}
      <View style={styles.actions}>
        <Control label="Zoom out" text="−" onPress={() => props.onStep(-1)} disabled={locked} styles={styles} />
        <Text style={styles.scale}>{props.scaleLabel}</Text>
        <Control label="Zoom in" text="+" onPress={() => props.onStep(1)} disabled={locked} styles={styles} />
        <Control label="Fit the image" text="Fit" onPress={props.onFit} disabled={locked} active={props.fitActive} styles={styles} />
        <Control label="Actual size" text="100%" onPress={props.onActual} disabled={locked} active={props.actualActive} styles={styles} />
        <Control label="Save image" text={saving ? "Saving" : "Save"} onPress={props.onSave} disabled={locked} styles={styles} />
        {props.onOpen ? <Control label="View full screen" text="Full" onPress={props.onOpen} disabled={disabled} styles={styles} /> : null}
        {props.onClose ? <Control label="Close" text="Close" onPress={props.onClose} disabled={false} styles={styles} /> : null}
      </View>
    </View>
  );
}

function Control(props: {
  label: string;
  text: string;
  onPress: () => void;
  disabled: boolean;
  active?: boolean;
  styles: ReturnType<typeof createStyles>;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.label}
      accessibilityState={{ disabled: props.disabled, selected: props.active === true }}
      disabled={props.disabled}
      onPress={props.onPress}
      hitSlop={4}
      style={[props.styles.button, props.active ? props.styles.buttonOn : null, props.disabled ? props.styles.buttonOff : null]}
    >
      <Text style={[props.styles.buttonText, props.active ? props.styles.buttonTextOn : null]}>{props.text}</Text>
    </Pressable>
  );
}

function createStyles(theme: PluginTheme, compact: boolean) {
  return StyleSheet.create({
    bar: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 6,
      paddingHorizontal: compact ? 8 : 10,
      paddingVertical: compact ? 8 : 7,
      backgroundColor: theme.colors.surface1,
    },
    label: {
      flexGrow: 1,
      flexShrink: 1,
      minWidth: 72,
      color: theme.colors.foreground,
      fontSize: 13,
      fontWeight: "600",
    },
    detail: {
      color: theme.colors.foregroundMuted,
      fontSize: 12,
    },
    scale: {
      minWidth: 44,
      textAlign: "center",
      color: theme.colors.foreground,
      fontSize: 12,
      fontVariant: ["tabular-nums"],
    },
    actions: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 6,
    },
    button: {
      minHeight: 36,
      paddingHorizontal: 10,
      borderRadius: 8,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: theme.colors.surface2,
    },
    buttonOn: {
      backgroundColor: theme.colors.accent,
    },
    buttonOff: {
      opacity: 0.45,
    },
    buttonText: {
      color: theme.colors.foreground,
      fontSize: 13,
      fontWeight: "600",
    },
    buttonTextOn: {
      color: theme.colors.accentForeground,
    },
  });
}
