<script lang="ts">
	import DataTable from '$lib/components/table/DataTable.svelte';
	import EditableCell from '$lib/components/table/EditableCell.svelte';
	import { kartenkundeQuestions } from './stores';
	import { createRender, createTable } from 'svelte-headless-table';
	import GroupBox from '$components/groupBox/GroupBox.svelte';

	const updateData = (rowDataId: string, columnId: string, newValue: unknown) => {
		kartenkundeQuestions.update((questions) =>
			questions.map((question) => {
				if (question.id !== rowDataId) {
					return question;
				}

				if (columnId === 'question') {
					return { ...question, question: String(newValue) };
				}

				const asNumber = Number(newValue);
				if (Number.isNaN(asNumber)) {
					return question;
				}

				return columnId === 'lat'
					? { ...question, location: { ...question.location, lat: asNumber } }
					: { ...question, location: { ...question.location, lng: asNumber } };
			})
		);
	};

	const EditableCellLabel: any = ({ column, row, value }: any) =>
		createRender(EditableCell, {
			row,
			column,
			value,
			onUpdateValue: updateData
		});

	const table = createTable(kartenkundeQuestions);
	const columns = table.createColumns([
		table.group({
			header: 'Frage',
			columns: [
				table.column({
					header: 'Frage',
					cell: EditableCellLabel,
					accessor: 'question'
				})
			]
		}),
		table.group({
			header: 'Antwort',
			columns: [
				table.column({
					header: 'Latitude',
					id: 'lat',
					cell: EditableCellLabel,
					accessor: (question) => question.location.lat
				}),
				table.column({
					header: 'Longitude',
					id: 'lng',
					cell: EditableCellLabel,
					accessor: (question) => question.location.lng
				})
			]
		})
	]);

	function createRow() {
		kartenkundeQuestions.update((questions) => [
			...questions,
			{
				id: crypto.randomUUID(),
				question: 'Neue Frage',
				location: { lat: 0, lng: 0 }
			}
		]);
	}

	function deleteRow(event: CustomEvent<string>) {
		kartenkundeQuestions.update((questions) =>
			questions.filter((question) => question.id !== event.detail)
		);
	}
</script>

<GroupBox title="Fragen" subtitle="Frage und zugehörige Koordinaten">
	<DataTable
		{columns}
		data={kartenkundeQuestions}
		on:createRow={createRow}
		on:deleteRow={deleteRow}
		allowDelete={true}
		createLabel="Frage hinzufügen"
		emptyMessage="Noch keine Fragen angelegt. Ohne Fragen kann das Spiel nicht starten."
	/>
</GroupBox>
