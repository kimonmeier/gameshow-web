declare const opaqueTag: unique symbol;

export type Opaque<TBase, TTag extends string> = TBase & { readonly [opaqueTag]: TTag };

export type PlayerId = Opaque<string, 'PlayerId'>;
export type GameId = Opaque<string, 'GameId'>;

export function asPlayerId(value: string): PlayerId {
	return value as PlayerId;
}

export function asGameId(value: string): GameId {
	return value as GameId;
}
