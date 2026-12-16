import { CloudOff } from "lucide-react-native";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  AccessibilityInfo,
  Animated,
  View,
  type DimensionValue,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../theme";
import { radius, space } from "../tokens";
import { Button, type IconComponent } from "./buttons";
import { Row, Stack, Text } from "./layout";

/** True when the phone asks apps to cut down on motion. */
export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((value) => active && setReduce(value))
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener?.(
      "reduceMotionChanged",
      setReduce,
    );
    return () => {
      active = false;
      sub?.remove();
    };
  }, []);
  return reduce;
}

/** One shared pulse so every skeleton on a screen breathes together. */
function usePulse(): Animated.Value {
  const reduce = useReduceMotion();
  const value = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (reduce) {
      value.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(value, {
          toValue: 0.45,
          duration: 700,
          useNativeDriver: true,
        }),
        Animated.timing(value, {
          toValue: 1,
          duration: 700,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reduce, value]);
  return value;
}

const PulseContext = createContext<Animated.Value | null>(null);

/**
 * Wraps the skeleton shapes for one piece of loading content. Screen readers hear
 * "Loading" once instead of every grey block.
 */
export function SkeletonGroup({
  children,
  label = "Loading",
  testID,
}: {
  children: ReactNode;
  label?: string;
  testID?: string;
}) {
  const pulse = usePulse();
  return (
    <PulseContext.Provider value={pulse}>
      <View
        accessible
        accessibilityLabel={label}
        accessibilityRole="progressbar"
        testID={testID}
      >
        <View
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          {children}
        </View>
      </View>
    </PulseContext.Provider>
  );
}

/** A grey placeholder in the shape of the content that is loading. */
export function Skeleton({
  width = "100%",
  height = 16,
  rounded = radius.sm,
}: {
  width?: DimensionValue;
  height?: number;
  rounded?: number;
}) {
  const { colors } = useTheme();
  const shared = useContext(PulseContext);
  const own = useRef(new Animated.Value(1)).current;
  return (
    <Animated.View
      style={{
        width,
        height,
        borderRadius: rounded,
        backgroundColor: colors.skeleton,
        opacity: shared ?? own,
      }}
    />
  );
}

/** Placeholder lines for a block of text; the last line is shorter, like real text. */
export function SkeletonText({
  lines = 2,
  lineHeight = 14,
}: {
  lines?: number;
  lineHeight?: number;
}) {
  return (
    <Stack gap="sm">
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton
          key={i}
          height={lineHeight}
          width={i === lines - 1 && lines > 1 ? "60%" : "100%"}
        />
      ))}
    </Stack>
  );
}

export interface EmptyStateProps {
  icon: IconComponent;
  title: string;
  message?: string;
  action?: { label: string; onPress: () => void };
  testID?: string;
}

/** What a list or screen shows when there is nothing in it yet, with a next step. */
export function EmptyState({
  icon: Icon,
  title,
  message,
  action,
  testID,
}: EmptyStateProps) {
  const { colors } = useTheme();
  return (
    <Stack gap="md" align="center" paddingY="xl" testID={testID}>
      <View
        style={{
          width: 64,
          height: 64,
          borderRadius: 32,
          backgroundColor: colors.mist,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Icon color={colors.link} size={28} strokeWidth={2} />
      </View>
      <Stack gap="xs" align="center">
        <Text variant="title" center accessibilityRole="header">
          {title}
        </Text>
        {message ? (
          <Text tone="muted" center>
            {message}
          </Text>
        ) : null}
      </Stack>
      {action ? (
        <Button label={action.label} onPress={action.onPress} size="medium" />
      ) : null}
    </Stack>
  );
}

export interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry: () => void;
  testID?: string;
}

/** A plain message about what went wrong, with Retry. */
export function ErrorState({
  title = "Couldn't load this",
  message,
  onRetry,
  testID,
}: ErrorStateProps) {
  return (
    <Stack gap="md" align="center" paddingY="xl" testID={testID}>
      <Stack gap="xs" align="center">
        <Text variant="subtitle" center accessibilityRole="header">
          {title}
        </Text>
        <Text tone="muted" center>
          {message}
        </Text>
      </Stack>
      <Button
        label="Retry"
        onPress={onRetry}
        variant="secondary"
        size="medium"
      />
    </Stack>
  );
}

/** Shown at the top of the app while the phone has no connection. */
export function OfflineBanner({ visible }: { visible: boolean }) {
  const { colors } = useTheme();
  if (!visible) return null;
  return (
    <Row
      gap="sm"
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
      testID="offline-banner"
      style={{
        backgroundColor: colors.dock,
        paddingHorizontal: space.lg,
        paddingVertical: space.sm,
        borderRadius: radius.pill,
        alignSelf: "center",
      }}
    >
      <CloudOff color={colors.accent} size={16} strokeWidth={2.4} />
      <Text variant="caption" tone="inverse">
        You're offline. Changes will sync later.
      </Text>
    </Row>
  );
}

interface ToastMessage {
  id: number;
  message: string;
}

const ToastContext = createContext<(message: string) => void>(() => undefined);

/**
 * Short messages that name what just happened, such as "Place saved". They sit above the
 * dock and fade after three seconds.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback((message: string) => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ id: Date.now(), message });
    AccessibilityInfo.announceForAccessibility?.(message);
    timer.current = setTimeout(() => setToast(null), 3000);
  }, []);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const value = useMemo(() => show, [show]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast ? (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: space.lg,
            right: space.lg,
            bottom: insets.bottom + 100,
            alignItems: "center",
          }}
        >
          <View
            testID="toast"
            style={{
              backgroundColor: colors.dock,
              borderRadius: radius.md,
              paddingHorizontal: space.lg,
              paddingVertical: space.md,
            }}
          >
            <Text variant="label" tone="inverse">
              {toast.message}
            </Text>
          </View>
        </View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast(): (message: string) => void {
  return useContext(ToastContext);
}
