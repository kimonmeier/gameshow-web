<script lang="ts">
	export let isFilled: boolean = false;
</script>

<span
	class="inline-block h-3.5 w-3.5 rounded-full transition-all duration-300 {isFilled
		? 'bg-success shadow-[0_0_10px_1px] shadow-success/60'
		: 'bg-base-content/15'}"
/>
