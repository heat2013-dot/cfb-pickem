import type { GameEvent } from "@/lib/events";

export default function EventLogo({ event }: { event: GameEvent }) {
  return (
    <>
      {event.logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={event.logo} alt={event.name} title={event.name} className="event-logo mx-auto h-16 w-24 min-w-24 object-contain" />
      ) : (
        <span className="mx-auto block w-24 text-center text-[11px] font-semibold leading-tight text-gray-600">
          {event.name}
        </span>
      )}
      {event.tag && (
        <span className="mx-auto mt-1 block w-24 text-center text-[10px] font-semibold uppercase leading-tight text-gray-500">
          {event.tag}
        </span>
      )}
    </>
  );
}
