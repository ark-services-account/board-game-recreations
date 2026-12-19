import { useState, useEffect } from "react";
import {
  Building2,
  ChevronRight,
  Gavel,
  Plus,
  Minus,
  DoorOpen,
  X,
  BookOpen,
  ArrowLeft,
  Hammer,
  ZoomIn,
  Flag,
} from "lucide-react";
import {
  BUILDING_COUNTS,
  DEEDS,
  TRACK,
  tariffRowFor,
  type HotelId,
} from "@hotel-tycoon/game-data";
import {
  isAuctionResponder,
  legalEntranceSpacesFor,
  type GameState,
  type EngineIntent,
} from "@hotel-tycoon/engine";
import { money, HOTEL_IDS_ORDER } from "../format";

export function hotelArt(id: HotelId) {
  return import.meta.env.BASE_URL+"edition/cards/H0" + (HOTEL_IDS_ORDER.indexOf(id) + 1) + ".jpg";
}
export const short = (id: HotelId) => DEEDS[id].label.replace(/^The /, "");
export function choices(state: GameState): HotelId[] {
  const p = state.pending;
  if (!p) return [];
  switch (p.kind) {
    case "buy_or_skip":
      return p.options.map((o) => o.hotelId);
    case "approve_build":
      return [p.plotId];
    case "free_build":
    case "declare_build":
      return p.eligiblePlots.map((o) => o.hotelId);
    case "place_entrance":
      return p.hotelIds;
    case "yellow_entrances":
      return p.offers.map((o) => o.hotelId);
    case "auction":
      return [p.hotelId];
  }
}
type Props = {
  state: GameState;
  me: string;
  selected: HotelId | null;
  space: number | null;
  select: (id: HotelId | null) => void;
  mark: (i: number | null) => void;
  inspect: (id: HotelId) => void;
  act: (a: EngineIntent) => void;
  bid: (amount?: number) => void;
  close: () => void;
  focus: (id: HotelId) => void;
  preview: (id: HotelId | null, n: number) => void;
};
export function ChoiceBar({ state, select, act }: Props) {
  const p = state.pending!;
  const ids = choices(state);
  const title =
    p.kind === "buy_or_skip"
      ? "Choose a property"
      : p.kind === "declare_build"
        ? "Choose a hotel for planning"
        : p.kind === "free_build"
          ? "Choose a free upgrade"
          : "Choose an entrance site";
  return (
    <div className="choiceBox">
      <div className="line">
        <strong>{title}</strong>
        <button className="quiet" onClick={() => act({ kind: "skip" })}>
          Skip
        </button>
      </div>
      <div className="options">
        {ids.map((id) => {
          const price =
            p.kind === "buy_or_skip"
              ? p.options.find((o) => o.hotelId === id)?.price
              : p.kind === "declare_build"
                ? DEEDS[id].buildingCostsInOrder[state.plots[id].buildings]
                : p.kind === "yellow_entrances"
                  ? DEEDS[id].entrance
                  : 0;
          return (
            <button key={id} onClick={() => select(id)}>
              <img alt="" src={hotelArt(id)} />
              <span>
                {short(id)}
                <small>
                  {p.kind === "declare_build"
                    ? "Roll first"
                    : price
                      ? money(price)
                      : "Free"}
                </small>
              </span>
              <ChevronRight size={17} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
export function PropertyAction({
  state,
  me,
  selected,
  select,
  space,
  mark,
  inspect,
  act,
  close,
  focus,
  preview,
}: Props) {
  const id = selected!,
    plot = state.plots[id],
    deed = DEEDS[id],
    total = BUILDING_COUNTS[id];
  const owner = state.seats.find((s) => s.id === plot.ownerSeatId);
  const cash = state.players.find((p) => p.seatId === me)?.money ?? 0;
  const mine = owner?.id === me;
  const turn = state.currentSeatId === me && state.phase !== "over";
  const p = turn ? state.pending : null;
  const active = p && choices(state).includes(id);
  const option =
    p?.kind === "buy_or_skip" ? p.options.find((o) => o.hotelId === id) : null;
  const [count, change] = useState(1);
  useEffect(() => {
    if (active && (p?.kind === "approve_build" || p?.kind === "free_build"))
      preview(id, p?.kind === "approve_build" && p.costs[0] > cash ? 0 : count);
    return () => preview(null, 0);
  }, [id, count, active, p?.kind, preview]);
  const [confirm, sell] = useState(false);
  const prices = p?.kind === "approve_build" ? p.costs : [];
  const max = prices.filter((cost) => cost <= cash).length;
  const price = prices[count - 1] ?? 0;
  const spaces = legalEntranceSpacesFor(state, id);
  const free = p?.kind === "place_entrance";
  const target =
    space !== null && spaces.includes(space)
      ? space
      : spaces.length === 1
        ? spaces[0]
        : null;
  const rate = plot.buildings
    ? tariffRowFor(deed, plot.buildings, plot.facility).stayTotals[0]
    : 0;
  const canSell = mine && turn && !state.pending && !state.auction;
  const canUpgrade = canSell && plot.buildings === total && !plot.facility;
  const description = owner
    ? (mine ? "Your property" : owner.name) +
      " · " +
      plot.buildings +
      "/" +
      total +
      " built" +
      (plot.facility ? " + facility" : "") +
      (rate ? " · " + money(rate) + "/night" : "")
    : "Bank owned · " + money(deed.land);
  return (
    <div className="choiceBox propertyAction">
      <div className="line">
        <button
          className="propertyTitle"
          onClick={() => inspect(id)}
          aria-label={"View deed for " + short(id)}
        >
          <img alt="" src={hotelArt(id)} />
          <span>
            <strong>
              {short(id)} <BookOpen size={15} />
            </strong>
            <small>{description}</small>
          </span>
        </button>
        <button
          className="quiet square"
          onClick={() => focus(id)}
          aria-label="Zoom in on hotel"
        >
          <ZoomIn />
        </button>
        {p?.kind !== "approve_build" && (
          <button
            className="quiet square"
            aria-label="Close property"
            onClick={close}
          >
            <X />
          </button>
        )}
      </div>
      {confirm ? (
        <>
          <p>
            Sell the entire site to the highest bidder? Bidding starts at $100.
            You keep the site if nobody bids.
          </p>
          <div className="line">
            <button className="secondary" onClick={() => sell(false)}>
              Cancel
            </button>
            <button
              className="primary"
              onClick={() => act({ kind: "sell", hotelId: id })}
            >
              <Gavel />
              Start auction
            </button>
          </div>
        </>
      ) : option ? (
        <>
          <div className="line">
            <button
              className="primary"
              disabled={cash < option.price}
              onClick={() => act({ kind: "buy", hotelId: id })}
            >
              {option.toBank ? "Buy" : "Repurchase"} {money(option.price)}
            </button>
            {option.toBank && (
              <button
                className="secondary"
                onClick={() => act({ kind: "auction", hotelId: id })}
              >
                <Gavel />
                Auction
              </button>
            )}
          </div>
          {cash < option.price && (
            <small>Insufficient cash to buy outright.</small>
          )}
        </>
      ) : active && p?.kind === "declare_build" ? (
        <>
          <small>
            Roll first, then decide how many to build. H finishes every building
            free.
          </small>
          <button
            className="primary"
            onClick={() => act({ kind: "declare_build", plotId: id })}
          >
            <Hammer /> Roll planning die
          </button>
        </>
      ) : active && p?.kind === "approve_build" ? (
        <>
          <strong>
            {p.face === "DOUBLE" ? "Double price" : "Planning approved"}{" "}
            {max ? "· How many?" : ""}
          </strong>
          {max > 0 && (
            <div className="line">
              <div className="stepper">
                <button
                  disabled={count === 1}
                  aria-label="Fewer buildings"
                  onClick={() => change(count - 1)}
                >
                  <Minus />
                </button>
                <b>{count}</b>
                <button
                  disabled={count >= max}
                  aria-label="More buildings"
                  onClick={() => change(count + 1)}
                >
                  <Plus />
                </button>
              </div>
              <button
                className="primary"
                onClick={() => act({ kind: "approve_build", count })}
              >
                <Hammer />
                Build · {money(price)}
              </button>
            </div>
          )}
          <small>
            {max
              ? count +
                (count === 1 ? " building" : " buildings") +
                " · " +
                money(cash - price) +
                " left after building"
              : "First building costs " +
                money(price) +
                ". You have " +
                money(cash) +
                ". Decline to keep your cash."}
          </small>
          <button className="quiet" onClick={() => act({ kind: "skip" })}>
            Decline for free
          </button>
        </>
      ) : active && p?.kind === "free_build" ? (
        <button
          className="primary"
          onClick={() => act({ kind: "free_build", plotId: id })}
        >
          <Building2 />
          {plot.buildings === total ? "Add free facility" : "Build for free"}
        </button>
      ) : active &&
        (p?.kind === "place_entrance" || p?.kind === "yellow_entrances") ? (
        <>
          <div className="targets">
            {spaces.map((i) => (
              <button
                className={target === i ? "selected" : ""}
                key={i}
                onClick={() => mark(i)}
                aria-label={"Space " + i}
              >
                {i}
              </button>
            ))}
          </div>
          <button
            className="primary"
            disabled={target === null || (!free && cash < deed.entrance)}
            onClick={() =>
              target !== null &&
              act({ kind: "entrance", hotelId: id, spaceIndex: target })
            }
          >
            <DoorOpen />
            {target === null
              ? "Tap an entrance space"
              : "Place at " +
                target +
                (free ? " · Free" : " · " + money(deed.entrance))}
          </button>
        </>
      ) : (
        <>
          <div className="line">
            <button className="secondary" onClick={() => inspect(id)}>
              <BookOpen />
              View deed
            </button>
            {canSell && (
              <button className="secondary" onClick={() => sell(true)}>
                <Gavel />
                Sell
              </button>
            )}
          </div>
          {canUpgrade ? (
            <button
              className="primary"
              disabled={cash < deed.facilityCost}
              onClick={() => act({ kind: "facility", hotelId: id })}
            >
              Add facility · {money(deed.facilityCost)}
            </button>
          ) : (
            <small>
              {mine
                ? canSell
                  ? "Build on a permit or free construction space."
                  : "Sell before rolling on your turn."
                : !owner
                  ? "Land on a nearby purchase space to buy or auction."
                  : plot.buildings
                    ? "Developed hotels are protected from repurchase."
                    : "Land on a nearby purchase space to repurchase."}
            </small>
          )}
        </>
      )}
      {p && !confirm && p.kind !== "auction" && p.kind !== "approve_build" && (
        <div className="line">
          <button className="quiet" onClick={() => select(null)}>
            <ArrowLeft size={16} />
            Back to choices
          </button>
          <button className="quiet" onClick={() => act({ kind: "skip" })}>
            Skip
          </button>
        </div>
      )}
    </div>
  );
}
export function AuctionBar({ state, me, bid, inspect }: Props) {
  const auction = state.auction!;
  const { hotelId, highBidderSeatId, highBid, sellerSeatId } = auction;
  const name = (id: string) =>
    state.seats.find((s) => s.id === id)?.name ?? "Bank";
  const can = isAuctionResponder(state, me);
  const title =
    auction.source === "bank"
      ? "Bank auction"
      : auction.source === "voluntary"
        ? name(sellerSeatId) + " is selling"
        : "Forced sale";
  return (
    <div className="choiceBox">
      <div className="line">
        <button className="propertyTitle" onClick={() => inspect(hotelId)}>
          <img alt="" src={hotelArt(hotelId)} />
          <span>
            <strong>
              {short(hotelId)} <BookOpen size={15} />
            </strong>
            <small>{title}</small>
          </span>
        </button>
        <b>{highBidderSeatId ? money(highBid) : "No bids"}</b>
      </div>
      {highBidderSeatId && (
        <small>
          {highBidderSeatId === me
            ? "You lead"
            : name(highBidderSeatId) + " leads"}{" "}
          with {money(highBid)}
        </small>
      )}
      {can ? (
        <div className="line">
          <button className="primary" onClick={() => bid(highBid + 100)}>
            <Gavel />
            Bid {money(highBid + 100)}
          </button>
          <button className="secondary" onClick={() => bid()}>
            <Flag />
            Pass
          </button>
        </div>
      ) : (
        highBidderSeatId !== me && (
          <small>
            {me === sellerSeatId
              ? "Waiting for bids…"
              : auction.passedSeats.includes(me)
                ? "You passed."
                : "Waiting for the other bidders…"}
          </small>
        )
      )}
    </div>
  );
}
export function SpaceInfo({ state, space, select, close }: Props) {
  const i = space!,
    entry = state.entrances[i],
    spot = TRACK[i];
  return (
    <div className="choiceBox">
      <div className="line">
        <strong>
          Space {i} · {spot.icon.replaceAll("_", " ")}
        </strong>
        <button
          className="quiet square"
          aria-label="Close space"
          onClick={close}
        >
          <X />
        </button>
      </div>
      {entry && <small>Entrance to {short(entry.hotelId)}</small>}
      <div className="options">
        {spot.frontagePlots.map((id) => (
          <button key={id} onClick={() => select(id)}>
            <img src={hotelArt(id)} alt="" />
            {short(id)} <ChevronRight />
          </button>
        ))}
      </div>
    </div>
  );
}
