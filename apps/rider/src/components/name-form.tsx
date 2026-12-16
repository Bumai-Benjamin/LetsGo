import { Button, Stack, TextField, type TextFieldHandle } from "@letsgo/ui";
import { useRef, useState } from "react";

const MAX = 60;
const TOO_LONG = `Use ${MAX} characters or fewer`;

export function firstNameProblem(firstName: string): string | null {
  const first = firstName.trim();
  if (!first) return "Enter your first name";
  if (first.length > MAX) return TOO_LONG;
  return null;
}

export function lastNameProblem(lastName: string): string | null {
  return lastName.trim().length > MAX ? TOO_LONG : null;
}

interface NameFormProps {
  initialFirst?: string;
  initialLast?: string;
  onSave: (firstName: string, lastName: string) => void;
  /** Lets the screen know about unsaved edits, so it can ask before leaving. */
  onDirtyChange?: (dirty: boolean) => void;
}

/** First and last name with "Save name". Saving is instant: the phone keeps it first. */
export function NameForm({
  initialFirst = "",
  initialLast = "",
  onSave,
  onDirtyChange,
}: NameFormProps) {
  const [first, setFirst] = useState(initialFirst);
  const [last, setLast] = useState(initialLast);
  const [errors, setErrors] = useState<{ first?: string; last?: string }>({});
  const lastField = useRef<TextFieldHandle>(null);

  const update = (nextFirst: string, nextLast: string) => {
    setFirst(nextFirst);
    setLast(nextLast);
    setErrors({});
    onDirtyChange?.(nextFirst !== initialFirst || nextLast !== initialLast);
  };

  const save = () => {
    const firstError = firstNameProblem(first) ?? undefined;
    const lastError = lastNameProblem(last) ?? undefined;
    if (firstError || lastError) {
      setErrors({ first: firstError, last: lastError });
      return;
    }
    onSave(first, last);
  };

  return (
    <Stack gap="xl">
      <Stack gap="lg">
        <TextField
          label="First name"
          placeholder="First name"
          value={first}
          onChangeText={(text) => update(text, last)}
          error={errors.first}
          autoComplete="given-name"
          textContentType="givenName"
          autoCapitalize="words"
          returnKeyType="next"
          onSubmitEditing={() => lastField.current?.focus()}
          submitBehavior="submit"
          testID="first-name"
        />
        <TextField
          ref={lastField}
          label="Last name"
          placeholder="Last name"
          hint="Optional"
          value={last}
          onChangeText={(text) => update(first, text)}
          error={errors.last}
          autoComplete="family-name"
          textContentType="familyName"
          autoCapitalize="words"
          returnKeyType="done"
          onSubmitEditing={save}
          testID="last-name"
        />
      </Stack>
      <Button label="Save name" onPress={save} block testID="save-name" />
    </Stack>
  );
}
