import type { GameEvent } from "@/lib/events";

export default function EventLogo({ event }: { event: GameEvent }) {
  return event.logo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={event.logo} alt={event.name} title={event.name} className="mx-auto h-12 w-16 object-contain" />
  ) : (
    <span className="mx-auto block w-16 text-center text-[11px] font-semibold leading-tight text-gray-600">
      {event.name}
    </span>
  );
}
