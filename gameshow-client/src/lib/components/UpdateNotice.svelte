<script lang="ts">
	import { desktop } from '../desktop';

	/** `required`: Mit dieser Version lässt der Server niemanden mehr mitspielen. */
	let { required = false }: { required?: boolean } = $props();
	let update = $state<{ version: string; ready: boolean; percent: number } | null>(null);
	let problem = $state('');

	$effect(() => desktop?.onUpdate((next) => (update = next)));
	$effect(() => {
		if (required) void desktop?.updateNow().then((error) => (problem = error ?? ''));
	});
</script>

{#if required || update?.ready}
	<div class="panel" role="status">
		{#if required}
			<h2>Neue Version nötig</h2>
			{#if !desktop}
				<p>Lade die Seite neu, um die aktuelle Version zu bekommen.</p>
			{:else if problem}
				<p class="error">{problem}</p>
				<button type="button" onclick={() => desktop?.updateNow().then((e) => (problem = e ?? ''))}>
					Nochmals versuchen
				</button>
			{:else}
				<p>Die App lädt sie gerade und startet danach neu.</p>
				<progress value={update?.percent ?? 0} max="100"></progress>
			{/if}
		{:else if update}
			<p>Version {update.version} ist bereit.</p>
			<button type="button" class="main" onclick={() => desktop?.installUpdate()}>
				Neu starten und aktualisieren
			</button>
		{/if}
	</div>
{/if}

<style>
	progress {
		width: 100%;
		accent-color: var(--violet);
	}
</style>
