import {
  Button,
  Chip,
  ErrorState,
  ListRow,
  Row,
  RowGroup,
  Skeleton,
  SkeletonGroup,
  Stack,
  Text,
  radius,
  space,
  useDockClearance,
  useTheme,
  useToast,
} from "@letsgo/ui";
import { Briefcase, House, MapPin, Plus } from "lucide-react-native";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MapBackdrop } from "../../components/map-backdrop";
import { Wordmark } from "../../components/wordmark";
import { usePopularPlaces, useSavedPlaces } from "../../lib/queries";
import type { SavedPlace } from "../../lib/types";

const savedIcon = { home: House, work: Briefcase, other: MapPin } as const;

/** Until booking is built after the design review, every way into it says so. */
const BOOKING_NEXT = "Booking opens in the next build";

function SavedPlaces() {
  const toast = useToast();
  const saved = useSavedPlaces();

  if (saved.isPending) {
    return (
      <SkeletonGroup label="Loading saved places" testID="saved-loading">
        <Row gap="sm">
          <Skeleton width={92} height={44} rounded={radius.pill} />
          <Skeleton width={84} height={44} rounded={radius.pill} />
          <Skeleton width={118} height={44} rounded={radius.pill} />
        </Row>
      </SkeletonGroup>
    );
  }
  if (saved.isError) {
    return (
      <Row gap="sm" wrap>
        <Text tone="muted">Couldn't load your saved places.</Text>
        <Button
          label="Retry"
          variant="ghost"
          size="medium"
          onPress={() => void saved.refetch()}
        />
      </Row>
    );
  }
  const places: SavedPlace[] = saved.data;
  return (
    <Stack gap="sm">
      <Row gap="sm" wrap>
        {places.map((place) => (
          <Chip
            key={place.id}
            label={place.name}
            icon={savedIcon[place.kind]}
            onPress={() => toast(BOOKING_NEXT)}
          />
        ))}
        <Chip
          label="Add place"
          icon={Plus}
          tone="dashed"
          onPress={() => toast("Saving places opens in the next build")}
          testID="add-place"
        />
      </Row>
      {places.length === 0 ? (
        <Text variant="caption" tone="muted" testID="saved-empty">
          Save Home and Work to book them in one tap.
        </Text>
      ) : null}
    </Stack>
  );
}

function PopularPlaces() {
  const toast = useToast();
  const popular = usePopularPlaces();

  if (popular.isPending) {
    return (
      <SkeletonGroup label="Loading popular places" testID="popular-loading">
        <Stack gap="lg" padding="lg">
          {[0, 1, 2].map((row) => (
            <Row key={row} gap="md">
              <Skeleton width={36} height={36} rounded={18} />
              <Skeleton width={row === 1 ? "45%" : "60%"} height={16} />
            </Row>
          ))}
        </Stack>
      </SkeletonGroup>
    );
  }
  if (popular.isError) {
    return (
      <ErrorState
        title="Couldn't load popular places"
        message="Check your connection and try again."
        onRetry={() => void popular.refetch()}
      />
    );
  }
  if (popular.data.length === 0) {
    return (
      <Text tone="muted">
        No popular places yet. They'll show here as riders book trips.
      </Text>
    );
  }
  return (
    <RowGroup>
      {popular.data.map((place) => (
        <ListRow
          key={place.id}
          title={place.name}
          subtitle={place.detail}
          icon={MapPin}
          onPress={() => toast(BOOKING_NEXT)}
        />
      ))}
    </RowGroup>
  );
}

export default function HomeScreen() {
  const { colors } = useTheme();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const clearOfDock = useDockClearance();

  return (
    <View style={{ flex: 1, backgroundColor: colors.mapGround }}>
      <MapBackdrop />

      <View
        style={{
          position: "absolute",
          top: insets.top + space.sm,
          left: 20,
          paddingHorizontal: space.md,
          paddingVertical: space.xs,
          borderRadius: radius.pill,
          backgroundColor: colors.surface,
          shadowColor: colors.shadow,
          shadowOpacity: 0.12,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 4 },
          elevation: 4,
        }}
      >
        <Wordmark size={20} />
      </View>

      <View
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          maxHeight: "64%",
          backgroundColor: colors.surface,
          borderTopLeftRadius: radius.xl,
          borderTopRightRadius: radius.xl,
          shadowColor: colors.shadow,
          shadowOpacity: 0.1,
          shadowRadius: 24,
          shadowOffset: { width: 0, height: -8 },
          elevation: 12,
        }}
      >
        <ScrollView
          contentContainerStyle={{
            padding: 20,
            paddingTop: space.md,
            paddingBottom: clearOfDock,
            gap: space.lg,
          }}
        >
          <View
            style={{
              width: 40,
              height: 4,
              borderRadius: 2,
              backgroundColor: colors.line,
              alignSelf: "center",
            }}
          />
          <Text variant="display" accessibilityRole="header">
            Where to?
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Enter destination"
            onPress={() => toast(BOOKING_NEXT)}
            testID="where-to"
            style={({ pressed }) => ({
              minHeight: 56,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: colors.line,
              backgroundColor: colors.raised,
              paddingHorizontal: space.lg,
              flexDirection: "row",
              alignItems: "center",
              gap: space.md,
              opacity: pressed ? 0.8 : 1,
            })}
          >
            <MapPin color={colors.link} size={22} strokeWidth={2.2} />
            <Text tone="muted">Enter destination</Text>
          </Pressable>
          <SavedPlaces />
          <Stack gap="sm">
            <Text variant="overline" tone="muted" accessibilityRole="header">
              POPULAR PLACES
            </Text>
            <PopularPlaces />
          </Stack>
        </ScrollView>
      </View>
    </View>
  );
}
