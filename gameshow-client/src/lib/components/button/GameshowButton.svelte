<script lang="ts">
	/** DaisyUI button variant. */
	export let variant: 'primary' | 'secondary' | 'accent' | 'ghost' | 'neutral' | 'success' | 'warning' | 'error' = 'primary';
	export let size: 'xs' | 'sm' | 'md' | 'lg' = 'sm';
	export let outline = false;
	export let wide = false;
	export let loading = false;
	export let type: 'button' | 'submit' = 'button';

	let className = '';
	let disabledBool = false;

	export { className as class };
	export { disabledBool as disabled };

	const variants = {
		primary: 'btn-primary',
		secondary: 'btn-secondary',
		accent: 'btn-accent',
		ghost: 'btn-ghost',
		neutral: 'btn-neutral',
		success: 'btn-success',
		warning: 'btn-warning',
		error: 'btn-error'
	} as const;

	const sizes = {
		xs: 'btn-xs',
		sm: 'btn-sm',
		md: '',
		lg: 'btn-lg'
	} as const;
</script>

<button
	{type}
	disabled={disabledBool || loading}
	class="btn {variants[variant]} {sizes[size]} {outline ? 'btn-outline' : ''} {wide
		? 'btn-block'
		: ''} gap-2 normal-case {className}"
	on:click
>
	{#if loading}
		<span class="loading loading-spinner loading-xs" />
	{/if}
	<slot />
</button>
