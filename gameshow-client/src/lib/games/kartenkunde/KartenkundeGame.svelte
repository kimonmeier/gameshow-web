<script lang="ts">
	import KartenkundeMap from './KartenkundeMap.svelte';
	import KartenkundeScore from './KartenkundeScore.svelte';
	import { currentQuestion, currentQuestionNumber, totalQuestions } from './stores';
</script>

<div class="flex h-full w-full flex-col gap-4">
	<!-- The question banner is the focal point while a round runs. -->
	{#if $currentQuestion}
		<div
			class="flex shrink-0 items-center justify-center gap-4 rounded-box border border-primary/25 bg-base-200/70 px-6 py-3 shadow-glow backdrop-blur-sm"
		>
			<span
				class="badge badge-primary badge-lg shrink-0 font-sans text-xs font-semibold tracking-wider"
			>
				{$currentQuestionNumber} / {$totalQuestions}
			</span>
			<h2 class="truncate text-3xl tracking-wide">{$currentQuestion}</h2>
		</div>
	{/if}

	<div class="flex min-h-0 flex-1 gap-4">
		<div
			class="min-h-0 flex-1 overflow-hidden rounded-box border border-primary/25 bg-base-200/60 p-2 shadow-glow backdrop-blur-sm"
		>
			<KartenkundeMap />
		</div>

		<aside class="w-72 shrink-0 overflow-y-auto">
			<KartenkundeScore />
		</aside>
	</div>
</div>
