import { Button, Text, TextField, useToast } from "@letsgo/ui";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Phone, ShieldAlert } from "lucide-react-native";
import { useState } from "react";
import { callNumber, firstName } from "../../components/booking/driver-card";
import { Note, StepScreen } from "../../components/booking/parts";
import { useOutbox } from "../../lib/outbox";
import { formatLocal, phoneProblem, toE164 } from "../../lib/phone";
import { useBookings } from "../../lib/queries";
import { useSession } from "../../lib/session";
import { POLICE } from "../../lib/sos";
import {
  DESCRIPTION_MAX,
  descriptionProblem,
  topicTitle,
  type SupportTopic,
} from "../../lib/support";
import { flushNow } from "../../lib/sync";

/** What happened, and the best number to call back on. */
export default function ReportDetailsScreen() {
  const router = useRouter();
  const toast = useToast();
  const { booking: bookingId, topic: rawTopic } = useLocalSearchParams<{
    booking: string;
    topic: SupportTopic;
  }>();
  const topic = rawTopic ?? "other";
  const bookings = useBookings();
  const booking = bookings.data?.find((b) => b.id === bookingId);
  const driver = booking
    ? firstName(booking.departure.driver.name)
    : "the driver";
  const ownPhone = useSession((state) => state.phone) ?? "";
  const [description, setDescription] = useState("");
  const [phone, setPhone] = useState(formatLocal(ownPhone));
  const [tried, setTried] = useState(false);
  const lost = topic === "lost_item";

  const textProblem = descriptionProblem(description);
  const numberProblem = phone.trim() ? phoneProblem(phone) : null;

  const send = () => {
    setTried(true);
    if (textProblem || numberProblem || !bookingId) return;
    const contactPhone = phone.trim() ? toE164(phone) : undefined;
    // Saved on the phone first; the outbox sends it when there's signal.
    useOutbox.getState().add("createSupportTicket", {
      bookingId,
      topic,
      description: description.trim(),
      ...(contactPhone && contactPhone !== ownPhone ? { contactPhone } : {}),
    });
    void flushNow();
    router.replace(
      `/help/sent?topic=${topic}&driver=${encodeURIComponent(driver)}&phone=${encodeURIComponent(contactPhone ?? ownPhone)}`,
    );
  };

  return (
    <StepScreen
      title={topicTitle(topic)}
      action={{ label: "Send report", onPress: send, testID: "send-report" }}
    >
      <Text tone="muted">
        {lost
          ? `We'll pass your message to ${driver} and call you to arrange getting it back.`
          : "Tell us what happened. Our support team reads every report."}
      </Text>
      {topic === "unsafe" ? (
        <Note icon={ShieldAlert} tone="danger" testID="unsafe-note">
          {`If you're in danger now, call ${POLICE} (Namibian Police).`}
        </Note>
      ) : null}
      {topic === "unsafe" ? (
        <Button
          label={`Call ${POLICE}`}
          variant="danger"
          icon={Phone}
          block
          onPress={() => void callNumber(POLICE, toast)}
        />
      ) : null}
      <TextField
        label={lost ? "What did you leave behind?" : "What happened?"}
        hint={lost ? "Anything that helps us find it" : undefined}
        placeholder={
          lost
            ? "On the back seat. It has a laptop inside."
            : "What happened, and when"
        }
        value={description}
        onChangeText={setDescription}
        multiline
        maxLength={DESCRIPTION_MAX}
        error={tried ? (textProblem ?? undefined) : undefined}
        testID="report-description"
      />
      <TextField
        label="Best number to reach you (optional)"
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        prefix={<Text tone="muted">+264</Text>}
        placeholder="81 234 5678"
        error={tried ? (numberProblem ?? undefined) : undefined}
        testID="report-phone"
      />
    </StepScreen>
  );
}
