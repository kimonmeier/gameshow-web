<script lang="ts">
	import GroupBox from '$lib/components/groupBox/GroupBox.svelte';
	import { isBuzzerLocked } from '$lib/stores/BuzzerStore';
	import App from '$services/GameManager';
	import Icon from '@iconify/svelte';

	function releaseBuzzer() {
		App.getInstance().requireSocket().emit('RELEASE_BUZZER');
	}

	function lockBuzzer() {
		App.getInstance().requireSocket().emit('LOCK_BUZZER');
	}
</script>

<GroupBox title="Steuerung" subtitle="Buzzer für die nächste Frage vorbereiten">
	<div slot="actions">
		<div class="badge gap-1.5 py-3 font-medium {$isBuzzerLocked ? 'badge-error' : 'badge-success'}">
			<Icon icon={$isBuzzerLocked ? 'mdi:lock' : 'mdi:lock-open-variant'} width="13" />
			{$isBuzzerLocked ? 'Gesperrt' : 'Frei'}
		</div>
	</div>

	<div class="grid gap-2 sm:grid-cols-2">
		<button
			class="btn btn-success gap-2 normal-case"
			disabled={!$isBuzzerLocked}
			on:click={releaseBuzzer}
		>
			<Icon icon="mdi:lock-open-variant-outline" width="20" />
			Buzzer freigeben
		</button>
		<button
			class="btn btn-error gap-2 normal-case"
			disabled={$isBuzzerLocked}
			on:click={lockBuzzer}
		>
			<Icon icon="mdi:lock-outline" width="20" />
			Buzzer sperren
		</button>
	</div>
</GroupBox>
