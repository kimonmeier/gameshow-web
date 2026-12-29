<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import DevicePicker from '$lib/components/DevicePicker.svelte';
	import UpdateNotice from '$lib/components/UpdateNotice.svelte';
	import { desktop } from '$lib/desktop';
	import { recall, remember } from '$lib/memory';
	import { REASONS, session, toServerUrl, type Entry } from '$lib/session.svelte';
	import type { FairplayLevel, Role } from 'gameshow-lib/protocol';
	import { onMount } from 'svelte';

	const ROLES: { value: Role; label: string }[] = [
		{ value: 'player', label: 'Mitspielen' },
		{ value: 'gamemaster', label: 'Gamemaster' },
		{ value: 'stage', label: 'Bühne' },
	];
	const TARGET: Record<Role, string> = {
		player: '/spielen',
		gamemaster: '/gamemaster',
		stage: '/buehne',
	};
	const SECRET_LABEL: Record<Role, string> = {
		player: 'Beitrittscode',
		gamemaster: 'Passwort',
		stage: 'Bühnen-Schlüssel',
	};
	const NOTICE: Record<FairplayLevel, string[]> = {
		relaxed: ['In dieser Show meldet die App nichts über dich.'],
		normal: [
			'wenn du während einer Runde das Spielfenster verlässt und wie lange, nie wohin',
			'wenn du etwas in ein Antwortfeld einfügst',
			'wenn deine Kamera ausfällt oder deine Leitung beim Buzzern stockt',
		],
		strict: [
			'wenn du während einer Runde das Spielfenster verlässt und wie lange, nie wohin',
			'wenn du etwas in ein Antwortfeld einfügst',
			'wenn deine Kamera ausfällt oder deine Leitung beim Buzzern stockt',
			'Die App läuft im Vollbild, dein Handy filmt als Raumkamera Hände und Bildschirm',
		],
	};

	let role = $state<Role>(recall('rolle', 'player', true));
	let address = $state(recall('server', '', true));
	let name = $state(recall('name', '', true));
	let secret = $state('');
	let consent = $state(false);
	let busy = $state(false);
	let level = $state<FairplayLevel | null>(null);
	let reached = $state(false);
	let local = $state<{ url: string; secret: string; addresses: string[] } | null>(null);
	let problem = $state('');
	let beta = $state(false);

	const server = $derived(toServerUrl(address));
	/** Noch reservierter Platz auf diesem Server. */
	const seat = $derived(role === 'player' ? session.savedToken(server) : null);
	const needsAddress = $derived(!!desktop && !address.trim());

	// Fragt den Server, was er meldet, damit der Hinweis vor dem Beitritt stimmt.
	$effect(() => {
		const url = server;
		reached = false;
		level = null;
		if (needsAddress) return;
		const abort = new AbortController();
		const timer = setTimeout(async () => {
			try {
				const answer = await fetch(`${url}/api/hallo`, { signal: abort.signal });
				level = ((await answer.json()) as { fairplay: FairplayLevel }).fairplay;
				reached = true;
			} catch {
				/* Beim Verbinden kommt die verständliche Meldung. */
			}
		}, 300);
		return () => {
			clearTimeout(timer);
			abort.abort();
		};
	});

	async function connect(entry: Entry, url = server) {
		if (busy) return;
		busy = true;
		remember('rolle', role, true);
		remember('server', address, true);
		remember('name', name, true);
		const ending = await session.connect(url, entry);
		busy = false;
		if (!ending) {
			// Nach einem Neuladen ist man ohne Eingabe wieder drin.
			if (role !== 'player') remember(`zugang.${role}`, { url, secret: entry.secret });
			await goto(TARGET[role]);
		} else if (role !== 'player') remember(`zugang.${role}`, null);
	}

	function submit(event: Event) {
		event.preventDefault();
		void connect(
			role === 'player' ? { role, secret, name, consent } : { role, secret: secret.trim() },
		);
	}
	const back = () => connect({ role: 'player', token: seat! });

	async function startLocal() {
		problem = '';
		busy = true;
		try {
			local = await desktop!.startLocalServer();
		} catch (error) {
			problem = (error as Error).message.replace(/^Error invoking.*?: (Error: )?/, '');
			busy = false;
			return;
		}
		busy = false;
		session.localAddresses = local.addresses;
		role = 'gamemaster';
		await connect({ role: 'gamemaster', secret: local.secret }, local.url);
	}

	onMount(() => {
		void desktop?.getBeta().then((on) => (beta = on));
		// Die Bühne in OBS: /?buehne=SCHLÜSSEL verbindet ohne Klick.
		const key = page.url.searchParams.get('buehne');
		if (key) {
			role = 'stage';
			const tryStage = async () => {
				await connect({ role: 'stage', secret: key });
				if (session.ending === 'UNREACHABLE') setTimeout(tryStage, 1_000);
			};
			return void tryStage();
		}
		if (session.ending) return;
		if (role === 'player') {
			if (seat) void back();
			return;
		}
		const saved = recall<{ url: string; secret: string } | null>(`zugang.${role}`, null);
		if (saved && !desktop) void connect({ role, secret: saved.secret }, saved.url);
	});
</script>

<svelte:head><title>Gameshow</title></svelte:head>

<div class="page">
	<h1>Gameshow</h1>

	{#if session.ending === 'UPDATE_REQUIRED'}
		<UpdateNotice required />
	{:else}
		<UpdateNotice />
		<form class="panel" onsubmit={submit}>
			<div class="roles" role="radiogroup" aria-label="Rolle">
				{#each ROLES as { value, label } (value)}
					<label class={[role === value && 'chosen']}>
						<input type="radio" name="role" {value} bind:group={role} />{label}
					</label>
				{/each}
			</div>

			{#if desktop || address}
				<label>
					Serveradresse
					<input bind:value={address} placeholder="show.example.ch" autocomplete="off" />
				</label>
			{/if}

			{#if seat}
				<p>Dein Platz auf diesem Server ist noch reserviert.</p>
				<button type="button" class="main" disabled={busy} onclick={back}>Weiterspielen</button>
			{:else}
				{#if role === 'player'}
					<label>
						Dein Name
						<input bind:value={name} maxlength="40" autocomplete="nickname" required />
					</label>
				{/if}
				<label>
					{SECRET_LABEL[role]}
					<input
						type={role === 'gamemaster' ? 'password' : 'text'}
						bind:value={secret}
						class={[role === 'player' && 'code']}
						autocomplete="off"
						required
					/>
				</label>
				{#if role !== 'stage'}<DevicePicker />{/if}
				{#if role === 'player'}
					<div class="notice">
						{#if level === 'relaxed'}
							<p>{NOTICE.relaxed[0]}</p>
						{:else}
							<p>Die App meldet dem Gamemaster in dieser Show:</p>
							<ul>
								{#each NOTICE[level ?? 'normal'] as line (line)}<li>{line}</li>{/each}
							</ul>
							<p>Nach der Show löscht der Server die Meldungen. Nichts wird aufgenommen.</p>
						{/if}
						<label class="check">
							<input type="checkbox" bind:checked={consent} required />Einverstanden
						</label>
					</div>
				{/if}
				<button type="submit" class="main" disabled={busy || needsAddress}>
					{busy ? 'Verbinde …' : role === 'player' ? 'Beitreten' : 'Verbinden'}
				</button>
			{/if}

			{#if problem || session.ending}
				<p class="error" role="alert">{problem || REASONS[session.ending!]}</p>
			{/if}
		</form>

		{#if desktop}
			<button type="button" disabled={busy} onclick={startLocal}>Show auf diesem PC starten</button>
			<p class="muted small">Zum Proben im Heimnetz. Version {desktop.version}</p>
			<label class="check small">
				<input type="checkbox" bind:checked={beta} onchange={() => desktop?.setBeta(beta)} />Neue
				Versionen zuerst testen (Beta)
			</label>
		{/if}
	{/if}
</div>

<style>
	.page {
		display: grid;
		gap: 1rem;
		justify-items: center;
		align-content: center;
		min-height: 100vh;
		padding: 2rem 1rem;
		background:
			radial-gradient(ellipse 50% 70% at 0% 40%, #a855f733, transparent),
			radial-gradient(ellipse 50% 70% at 100% 60%, #22d3ee26, transparent);
	}
	h1 {
		color: #fff;
		font: 400 4rem/1 var(--font-show);
		text-shadow: 0 0 40px var(--violet);
	}
	form {
		width: min(38rem, 100%);
	}
	.roles {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 0.4rem;
		padding: 0.3rem;
		border-radius: 0.9rem;
		background: #0f0d17;
	}
	.roles label {
		display: grid;
		place-items: center;
		min-height: 2.5rem;
		border-radius: 0.7rem;
		cursor: pointer;
	}
	.roles input {
		position: absolute;
		opacity: 0;
	}
	.roles .chosen {
		background: var(--violet);
	}
	.roles label:focus-within {
		outline: 3px solid var(--gold);
	}
	.code {
		text-transform: uppercase;
		letter-spacing: 0.15em;
	}
	.notice {
		display: grid;
		gap: 0.5rem;
		font-size: 0.95rem;
	}
	ul {
		margin: 0;
		padding-left: 1.2rem;
	}
	.check {
		display: flex;
		align-items: center;
		gap: 0.6rem;
	}
	.small {
		font-size: 0.9rem;
	}
	.page > :global(.panel) {
		width: min(38rem, 100%);
	}
</style>
