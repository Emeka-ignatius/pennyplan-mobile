import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { PageLoading, ReadProblem, SettingsPage, useProblemToast, useSettingsLang } from "@/components/settings/parts";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Text } from "@/components/ui/text";
import { TextField } from "@/components/ui/text-field";
import { useToast } from "@/components/ui/toast";
import { homeCopy } from "@/lib/messages/copy";
import { settingsCopy } from "@/lib/messages/settings-copy";
import { keys } from "@/lib/query/keys";
import { useMe } from "@/lib/queries/me";
import { updateName } from "@/lib/queries/settings";

/**
 * Profile (the hub's first row), as the web's profile screen for the parts the app has: your name, saved with its own
 * button, and who you are signed in as (email, else phone), which belongs to the sign-in and is changed there. Language
 * lives on the hub. A save that does not go through keeps what was typed in the box.
 */
export default function Profile() {
  const lang = useSettingsLang();
  const t = settingsCopy(lang);
  const copy = homeCopy(lang);
  const me = useMe();
  const queryClient = useQueryClient();
  const toast = useToast();
  const failed = useProblemToast(lang);
  // null until the person types: the box then shows the saved name, and a fresh read never overwrites what they typed
  const [typed, setTyped] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const saved = me.data?.name ?? "";
  const name = typed ?? saved;
  const clean = name.trim();
  const changed = !!clean && clean !== saved;

  async function save() {
    if (saving || !changed) return;
    setSaving(true);
    try {
      const next = await updateName(clean);
      queryClient.setQueryData(keys.me, next);
      setTyped(null);
      toast.show({ message: t.settingSaved, aboveNav: false });
    } catch (error) {
      failed(error); // the box keeps what was typed
    } finally {
      setSaving(false);
    }
  }

  const body = () => {
    if (me.isPending) return <PageLoading lang={lang} />;
    if (me.isError || !me.data) return <ReadProblem error={me.error} lang={lang} onRetry={() => void me.refetch()} retrying={me.isFetching} />;
    return (
      <>
        <Card className="gap-3">
          <TextField label={t.nameLabel} value={name} onChangeText={setTyped} maxLength={80} autoComplete="name" textContentType="name" returnKeyType="done" onSubmitEditing={() => void save()} testID="profile-name" />
          <Button label={copy.save} busyLabel={copy.saving} busy={saving} disabled={!changed} onPress={() => void save()} testID="profile-save" />
        </Card>

        <Card className="mt-4 gap-1" testID="profile-sign-in">
          <Text variant="label-md" className="text-pp-ink">
            {t.signedInAs}
          </Text>
          <Text variant="body-md" className="text-pp-ink" selectable>
            {me.data.email ?? me.data.phone ?? "–"}
          </Text>
          <Text variant="body-sm" className="text-pp-ink-muted">
            {t.signInNote}
          </Text>
        </Card>
      </>
    );
  };

  return (
    <SettingsPage title={t.profileTitle} lang={lang} testID="profile-screen">
      {body()}
    </SettingsPage>
  );
}
