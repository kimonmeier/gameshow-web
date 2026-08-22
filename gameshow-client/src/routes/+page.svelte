<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import App from '$services/GameManager';
	import { currentPlayerId, isLoggedIn } from '$stores/CredentialStore';
	import ErrorMessage from '$components/alerts/ErrorMessage.svelte';
	import Icon from '@iconify/svelte';

	let errors: string | undefined;
	let link: string;
	let username: string;
	let isLoading = false;

	async function login() {
		if (isLoading) {
			return;
		}

		isLoading = true;

		await tick();

		const connected = await openConnection();

		if (!connected) {
			errors =
				'Beim Verbinden mit dem Server ist ein Fehler aufgetreten, bitte versuche es erneut!';
		} else {
			errors = undefined;

			App.getInstance().requireSocket().emit(
				'PLAYER_CONNECTING',
				username,
				link,
				(playerId, rejoinToken) => {
					currentPlayerId.set(playerId!);
					// Keeps the seat and score if the browser drops or refreshes.
					App.getInstance().rememberRejoinToken(rejoinToken);
					$isLoggedIn = true;

					// Go straight to the stage. Waiting here would strand anyone who
					// joins after the show already started, since SHOW_STARTED - the
					// only other thing that navigates - has long since fired.
					goto('/play');
				}
			);
		}

		isLoading = false;
	}

	async function openConnection(): Promise<boolean> {
		App.getInstance().startApp();

		while (!App.getInstance().isConnected) {
			await new Promise((resolve) => setTimeout(resolve, 1000));
		}

		return App.getInstance().isConnected;
	}

	/** Reclaim an existing seat before offering the login form. */
	async function tryRejoin(): Promise<boolean> {
		const token = App.getInstance().rejoinToken;

		if (!token) {
			return false;
		}

		if (!(await openConnection())) {
			return false;
		}

		return new Promise<boolean>((resolve) => {
			App.getInstance().requireSocket().emit('PLAYER_REJOINING', token, (playerId) => {
				if (!playerId) {
					// The grace period expired; fall back to a normal login.
					App.getInstance().forgetRejoinToken();
					resolve(false);
					return;
				}

				currentPlayerId.set(playerId);
				$isLoggedIn = true;
				resolve(true);
			});
		});
	}

	onMount(() => {
		if ($isLoggedIn) {
			goto('/play');
			return;
		}

		if (!$page.url.searchParams.has('public')) {
			isLoading = true;
			tryRejoin().then((rejoined) => {
				isLoading = false;
				if (rejoined) {
					goto('/play');
				}
			});
		}

		if ($page.url.searchParams.has('public')) {
			openConnection().then((isConnected) => {
				if (!isConnected) {
					return;
				}

				$isLoggedIn = true;

				tick().then(() => {
					goto('/public');
				});
			});
		}
	});
</script>

<svelte:head>
	<title>Gameshow · Login</title>
</svelte:head>

<div class="stage flex min-h-screen items-center justify-center p-4">
	<div class="w-full max-w-md animate-rise-in">
		<div class="mb-8 text-center">
			<div
				class="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-box bg-primary/15 text-primary ring-1 ring-primary/25"
			>
				<Icon icon="mdi:trophy-variant-outline" width="34" />
			</div>
			<h1 class="font-display text-4xl tracking-wide">Gameshow</h1>
			<p class="mt-2 text-sm text-base-content/55">
				Melde dich an, um als Spieler teilzunehmen.
			</p>
		</div>

		<div class="glass-panel p-6 sm:p-8">
			<form class="flex flex-col gap-4" on:submit|preventDefault={login}>
				<label class="form-control w-full">
					<div class="label pb-1">
						<span class="label-text font-medium">Name</span>
					</div>
					<div class="relative">
						<span class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-base-content/35">
							<Icon icon="mdi:account-outline" width="18" />
						</span>
						<input
							class="input input-bordered w-full bg-base-100/60 pl-10 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
							type="text"
							placeholder="Dein Anzeigename"
							autocomplete="nickname"
							disabled={isLoading}
							bind:value={username}
						/>
					</div>
				</label>

				<label class="form-control w-full">
					<div class="label pb-1">
						<span class="label-text font-medium">Webcam Link</span>
					</div>
					<div class="relative">
						<span class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-base-content/35">
							<Icon icon="mdi:video-outline" width="18" />
						</span>
						<input
							class="input input-bordered w-full bg-base-100/60 pl-10 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
							type="url"
							placeholder="https://vdo.ninja/?view=..."
							disabled={isLoading}
							bind:value={link}
						/>
					</div>
					<div class="label pt-1">
						<span class="label-text-alt text-base-content/45">
							Wird als dein Kamerabild in der Show eingebunden.
						</span>
					</div>
				</label>

				<button
					class="btn btn-primary mt-2 w-full gap-2 normal-case shadow-glow"
					type="submit"
					disabled={isLoading || !username}
				>
					{#if isLoading}
						<span class="loading loading-spinner loading-sm" />
						Verbinde…
					{:else}
						<Icon icon="mdi:login-variant" width="20" />
						Beitreten
					{/if}
				</button>
			</form>

			{#if errors}
				<div class="mt-4">
					<ErrorMessage message={errors} />
				</div>
			{/if}
		</div>

		<p class="mt-6 text-center text-xs text-base-content/35">
			Du bist der Moderator?
			<a href="/gamemaster" class="link link-hover font-medium text-primary">Zum Gamemaster-Panel</a>
		</p>
	</div>
</div>
