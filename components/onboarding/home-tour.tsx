/**
 * components/onboarding — README
 * ==============================
 * Setup's shared pieces (the screens are in app/onboarding/) and the Home tour.
 *
 *   setup-path.ts       which screens each "use PennyPlan for" answer leads to, step counts, resume rule, routes
 *   setup-actions.ts    what each screen saves (PATCH /v1/me, accounts), `markOnboarded`, `finishSetup`
 *   setup-context.tsx   what was chosen so far, shared by the setup routes (provider in app/onboarding/_layout.tsx)
 *   channels.ts         "Where does your money live?" choices and rules
 *   first-spend-*.ts    the first-spend read-back and save (through the outbox)
 *   income-tiles.tsx, parts.tsx   stage tiles, pills, back button
 *   use-home-tour.ts    WHEN the Home tour shows (the web's rule: once per person, account + this phone)
 *   home-tour.tsx       the Home tour itself (P1-HomeTour), this file
 *
 * MOUNTING THE HOME TOUR (Home agent), one line inside the Home screen, after its content:
 *
 *   <HomeTour targetRef={pennyBarRef} blocked={sheetOpen} />
 *
 * `targetRef` is a ref on the Penny Bar's outer <View> (the tour rings it and puts its card under it); `blocked` is true
 * while a sheet or entry detail is open (optional). It renders nothing once the person has seen it.
 *
 * The business Home mounts the same card with `tour="business"` (B3-BusinessTour): it rings the quick-capture bar with "Log a sale
 * the way you'd say it." The web's business tour has four stops; the artboard draws one, and the phone follows the artboard.
 */
import { useEffect, useState, type RefObject } from "react";
import { Modal, View, useWindowDimensions, type LayoutChangeEvent } from "react-native";

import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { businessOnboardingCopy } from "@/lib/messages-native/business-onboarding-copy";
import { langOf, onboardingText } from "@/lib/messages-native/onboarding-copy";
import { useMe } from "@/lib/queries/me";
import { padBox, placeCard, type Box } from "@/lib/tour/tour-logic";

import { useHomeTour, type TourStore } from "./use-home-tour";

const RING_PAD = 6; // the light orange ring sits 6 px outside the Penny Bar (3 px outline, 3 px offset, as drawn)
const SIDE = 16; // the card spans the screen less 16 px each side, like the Penny Bar

type Measurable = { measureInWindow: (callback: (x: number, y: number, width: number, height: number) => void) => void };

export interface HomeTourProps {
  /** the Penny Bar's outer View */
  targetRef?: RefObject<Measurable | null>;
  /** a sheet or the entry detail is open: wait */
  blocked?: boolean;
  /** which first-run card: the personal Home's (P1-HomeTour) or the business Home's (B3-BusinessTour) */
  tour?: "home" | "business";
  /** tests only */
  store?: TourStore;
  delayMs?: number;
}

/**
 * P1-HomeTour (DESIGN.md: "land on Home with the Penny Bar focused and a coach-mark: Log your first spend. Try
 * 'airtime 500'."). One card over a dimmed Home, pointing at the Penny Bar, with "Skip tour" and "Got it"; both count
 * as seen. Android's back button skips it too. No animation (cheap phones; DESIGN.md "Motion").
 */
export function HomeTour({ targetRef, blocked = false, store, delayMs, tour: which = "home" }: HomeTourProps) {
  const tour = useHomeTour({ blocked, store, delayMs, tour: which });
  const me = useMe();
  const lang = langOf(me.data?.language);
  const copy = onboardingText(lang);
  const title = which === "business" ? businessOnboardingCopy(lang).tourTitle : copy.homeTourTitle;
  const body = which === "business" ? businessOnboardingCopy(lang).tourBody : copy.homeTourBody;
  const viewport = useWindowDimensions();
  const [target, setTarget] = useState<Box | null>(null);
  const [cardHeight, setCardHeight] = useState(0);

  useEffect(() => {
    if (!tour.show) return;
    const node = targetRef?.current;
    if (!node) return setTarget(null);
    node.measureInWindow((x, y, width, height) => setTarget(width > 0 && height > 0 ? { left: x, top: y, width, height } : null));
  }, [tour.show, targetRef]);

  if (!tour.show) return null;

  const cardWidth = viewport.width - SIDE * 2;
  const ring = target ? padBox(target, RING_PAD) : null;
  const place = ring && cardHeight ? placeCard(ring, viewport, { width: cardWidth, height: cardHeight }, 16, SIDE) : null;
  const onCard = (e: LayoutChangeEvent) => setCardHeight(e.nativeEvent.layout.height);

  return (
    <Modal transparent visible statusBarTranslucent onRequestClose={tour.finish} animationType="none">
      <View className="flex-1 bg-pp-scrim" testID="home-tour">
        {ring ? (
          <View
            pointerEvents="none"
            importantForAccessibility="no-hide-descendants"
            className="absolute rounded-pp-xl border-[3px] border-pp-brand-on-dark"
            style={{ left: ring.left, top: ring.top, width: ring.width, height: ring.height }}
          />
        ) : null}
        <View
          accessibilityViewIsModal
          accessibilityLabel={copy.tourDialogLabel}
          onLayout={onCard}
          className="absolute rounded-pp-lg bg-pp-surface p-4"
          // Until the card has measured itself (or with nothing to point at), it sits at the foot of the screen.
          style={place ? { left: place.left, top: place.top, width: cardWidth } : { left: SIDE, right: SIDE, bottom: SIDE * 6 }}
          testID="home-tour-card"
        >
          {place?.side === "below" ? (
            <View pointerEvents="none" className="absolute -top-[7px] left-7 h-3.5 w-3.5 bg-pp-surface" style={{ transform: [{ rotate: "45deg" }] }} />
          ) : null}
          <Text variant="title-md" weight="bold" accessibilityRole="header">
            {title}
          </Text>
          <Text variant="body-md" className="mt-1 text-pp-ink-muted">
            {body}
          </Text>
          <View className="mt-3 flex-row items-center justify-end gap-2">
            <Button variant="ghost" label={copy.tourSkip} fullWidth={false} onPress={tour.finish} testID="home-tour-skip" />
            <Button variant="primary" label={copy.tourDone} fullWidth={false} onPress={tour.finish} testID="home-tour-done" />
          </View>
        </View>
      </View>
    </Modal>
  );
}
