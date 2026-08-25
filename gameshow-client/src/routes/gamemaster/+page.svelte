<script lang="ts">
	import Tabs from '$components/tabs/Tabs.svelte';
	import App from '$services/GameManager';
	import GenericTab from '$components/gamemaster/tabs/GenericTab.svelte';
	import type { TabInfo } from '$components/tabs/Tabs.types';
	import { isGamemaster } from '$stores/CredentialStore';
	import { onMount, tick } from 'svelte';
	import SoundTab from '$lib/components/gamemaster/tabs/SoundTab.svelte';
	import BuzzerTab from '$lib/components/gamemaster/tabs/BuzzerTab.svelte';
	import ErrorMessage from '$components/alerts/ErrorMessage.svelte';
	import { gamesWithGamemasterTab } from '$games/registry';
	import { player } from '$stores/gamemaster/PlayerStore';
	import { gameshowStarted } from '$stores/GameStore';
	import Icon from '@iconify/svelte';
	import ExportTab from '$components/gamemaster/tabs/ExportTab.svelte';
	import ImportTab from '$components/gamemaster/tabs/ImportTab.svelte';
	import ExpertTab from '$components/gamemaster/expert/ExpertTab.svelte';
	import { expertMode } from '$stores/ExpertStore';

	/** Survives a page refresh mid-show, but is gone once the tab closes. */
	const SECRET_STORAGE_KEY = 'gameshow.gamemasterSecret';

	let secret = '';
	let connected = false;
	let isConnecting = false;
	let errors: string | undefined;

	async function connect() {
		if (isConnecting || secret.length === 0) {
			return;
		}

		isConnecting = true;
		errors = undefined;
		await tick();

		App.getInstance().startApp({ gamemasterSecret: secret });

		// Either the socket comes up or the handshake is refused; both settle fast.
		const deadline = Date.now() + 10_000;
		while (!App.getInstance().isConnected && App.getInstance().connectError == undefined) {
			if (Date.now() > deadline) {
				break;
			}
			await new Promise((resolve) => setTimeout(resolve, 100));
		}

		const refusal = App.getInstance().connectError;

		if (refusal?.reason === 'invalid-secret') {
			errors = 'Das Gamemaster-Passwort ist falsch.';
			sessionStorage.removeItem(SECRET_STORAGE_KEY);
		} else if (refusal != undefined || !App.getInstance().isConnected) {
			// Distinguishing these matters: a stored password is still valid when
			// the server is simply down, so it must not be thrown away here.
			errors = 'Server nicht erreichbar. Läuft gameshow-server?';
		} else {
			sessionStorage.setItem(SECRET_STORAGE_KEY, secret);
			$isGamemaster = true;
			connected = true;
		}

		isConnecting = false;
	}

	function signOut() {
		sessionStorage.removeItem(SECRET_STORAGE_KEY);
		location.reload();
	}

	onMount(() => {
		const stored = sessionStorage.getItem(SECRET_STORAGE_KEY);

		if (stored) {
			secret = stored;
			connect();
		}
	});

	// Fixed show-wide tabs, then one per game that offers a gamemaster panel.
	$: tabs = [
		{ label: 'Generell', value: 'generic', component: GenericTab },
		{ label: 'Buzzer', value: 'buzzer', component: BuzzerTab },
		...gamesWithGamemasterTab().map((module) => ({
			label: module.displayName,
			value: module.id as string,
			component: module.gamemasterTab!
		})),
		{ label: 'Sound', value: 'sound', component: SoundTab },
		{ label: 'Export', value: 'export', component: ExportTab },
		{ label: 'Import', value: 'import', component: ImportTab },
		...($expertMode ? [{ label: 'Experte', value: 'expert', component: ExpertTab }] : [])
	] satisfies TabInfo<string>[];

	let activeTab = 'generic';

	// Leaving expert mode while its tab is open would show an empty panel.
	$: if (!$expertMode && activeTab === 'expert') {
		activeTab = 'generic';
	}
</script>

<svelte:head>
	<title>Gameshow · Gamemaster</title>
</svelte:head>

{#if connected}
	<div class="stage flex h-screen flex-col">
		<header
			class="navbar sticky top-0 z-30 min-h-0 border-b border-base-content/10 bg-base-200/80 px-4 py-2 backdrop-blur-md"
		>
			<div class="flex-1 items-center gap-3">
				<div
					class="flex h-9 w-9 items-center justify-center rounded-btn bg-primary/15 text-primary ring-1 ring-primary/25"
				>
					<Icon icon="mdi:tune-vertical-variant" width="20" />
				</div>
				<div class="leading-tight">
					<div class="text-sm font-semibold">Gamemaster</div>
					<div class="text-xs text-base-content/45">Steuerpult</div>
				</div>
			</div>

			<div class="flex flex-none items-center gap-2">
				<div class="badge badge-ghost gap-1.5 border-base-content/15 py-3 font-medium">
					<Icon icon="mdi:account-group-outline" width="15" />
					{$player.length}
					{$player.length === 1 ? 'Spieler' : 'Spieler'}
				</div>

				<div
					class="badge gap-1.5 py-3 font-medium {$gameshowStarted
						? 'badge-success'
						: 'badge-ghost border-base-content/15'}"
				>
					<span
						class="inline-block h-1.5 w-1.5 rounded-full {$gameshowStarted
							? 'animate-pulse bg-success-content'
							: 'bg-base-content/40'}"
					/>
					{$gameshowStarted ? 'Show läuft' : 'Bereit'}
				</div>

				<label
					class="flex cursor-pointer items-center gap-2 rounded-btn px-2.5 py-1.5 transition-colors hover:bg-base-content/5"
					title="Manuelle Überschreibungen freischalten"
				>
					<Icon
						icon="mdi:wrench-outline"
						width="16"
						class={$expertMode ? 'text-warning' : 'text-base-content/40'}
					/>
					<span class="hidden text-xs font-medium text-base-content/70 lg:inline">Experte</span>
					<input
						type="checkbox"
						class="toggle toggle-warning toggle-sm"
						checked={$expertMode}
						on:change={() => expertMode.toggle()}
					/>
				</label>

				<a href="/?public" target="_blank" rel="noreferrer" class="btn btn-ghost btn-sm gap-2 normal-case">
					<Icon icon="mdi:monitor-eye" width="18" />
					<span class="hidden sm:inline">Bühne</span>
				</a>

				<button class="btn btn-ghost btn-sm gap-2 normal-case" on:click={signOut}>
					<Icon icon="mdi:logout-variant" width="18" />
					<span class="hidden sm:inline">Abmelden</span>
				</button>
			</div>
		</header>

		<main class="min-h-0 flex-1 overflow-hidden px-4 py-4">
			<div class="mx-auto flex h-full max-w-6xl flex-col">
				<Tabs items={tabs} bind:activeTabValue={activeTab} />
			</div>
		</main>
	</div>
{:else}
	<div class="stage flex min-h-screen items-center justify-center p-4">
		<div class="w-full max-w-md animate-rise-in">
			<div class="mb-8 text-center">
				<div
					class="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-box bg-primary/15 text-primary ring-1 ring-primary/25"
				>
					<Icon icon="mdi:shield-key-outline" width="34" />
				</div>
				<h1 class="font-display text-4xl tracking-wide">Gamemaster</h1>
				<p class="mt-2 text-sm text-base-content/55">
					Nur mit Passwort. Ohne kann niemand die Show steuern.
				</p>
			</div>

			<div class="glass-panel p-6 sm:p-8">
				<form class="flex flex-col gap-4" on:submit|preventDefault={connect}>
					<label class="form-control w-full">
						<div class="label pb-1">
							<span class="label-text font-medium">Passwort</span>
						</div>
						<div class="relative">
							<span
								class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-base-content/35"
							>
								<Icon icon="mdi:lock-outline" width="18" />
							</span>
							<input
								class="input input-bordered w-full bg-base-100/60 pl-10 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
								type="password"
								autocomplete="current-password"
								placeholder="••••••••"
								disabled={isConnecting}
								bind:value={secret}
							/>
						</div>
					</label>

					<button
						class="btn btn-primary mt-2 w-full gap-2 normal-case shadow-glow"
						type="submit"
						disabled={isConnecting || secret.length === 0}
					>
						{#if isConnecting}
							<span class="loading loading-spinner loading-sm" />
							Verbinde…
						{:else}
							<Icon icon="mdi:login-variant" width="20" />
							Verbinden
						{/if}
					</button>
				</form>

				{#if errors}
					<div class="mt-4">
						<ErrorMessage message={errors} title="Anmeldung fehlgeschlagen" />
					</div>
				{/if}
			</div>

			<p class="mt-6 text-center text-xs text-base-content/35">
				Gesetzt über <code class="rounded bg-base-content/10 px-1.5 py-0.5">GAMEMASTER_SECRET</code>
			</p>
		</div>
	</div>
{/if}
