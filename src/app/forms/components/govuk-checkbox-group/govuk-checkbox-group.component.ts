import { CommonModule } from '@angular/common';
import { Component, computed, forwardRef, input, model, output } from '@angular/core';
import { ControlValueAccessor, FormsModule, NG_VALUE_ACCESSOR } from '@angular/forms';
import { TagComponent } from '@components/tag/tag.component';
import { GovukFormGroupBaseComponent } from '@forms/components/govuk-form-group-base/govuk-form-group-base.component';

interface CheckboxOption {
	value: unknown;
	label: string;
	group?: string;
}

@Component({
	selector: 'govuk-checkbox-group',
	imports: [CommonModule, FormsModule, TagComponent],
	templateUrl: './govuk-checkbox-group.component.html',
	styleUrls: ['./govuk-checkbox-group.component.scss'],
	providers: [
		{
			provide: NG_VALUE_ACCESSOR,
			useExisting: forwardRef(() => GovukCheckboxGroupComponent),
			multi: true,
		},
	],
})
export class GovukCheckboxGroupComponent extends GovukFormGroupBaseComponent implements ControlValueAccessor {
	readonly blur = output<FocusEvent>();
	readonly focus = output<FocusEvent>();
	readonly regex = input<RegExp | string>();
	readonly seperator = input<string>();

	value = model<unknown[] | null>(null);
	size = input<'small' | 'regular'>('regular');

	readonly options = input.required<CheckboxOption[]>();
	readonly groupedOptions = computed(() => {
		const options = this.options();
		if (!options.some((option) => option.group)) return [];
		const groups = new Map<string, CheckboxOption[]>();
		for (const option of options) {
			const label = option.group ?? '';
			const items = groups.get(label) ?? [];
			items.push(option);
			groups.set(label, items);
		}
		return Array.from(groups, ([label, options]) => ({ label, options }));
	});

	writeValue(obj: any): void {
		if (typeof obj === 'string') {
			const regex = this.regex();
			const seperator = this.seperator();
			const delimiter = regex ? new RegExp(regex) : seperator;
			if (delimiter) {
				const value = obj.split(delimiter);
				this.value.set(value);
				this.onChange(value);
			} else {
				this.value.set([obj]);
				this.onChange([obj]);
			}
		} else {
			this.value.set(obj);
			this.onChange(obj);
		}
	}

	toggle(option: any) {
		const value = this.value();

		if (!value) {
			this.value.set([option]);
			this.onChange(this.value());
			return;
		}

		const arr = [...value];
		arr.includes(option) ? arr.splice(arr.indexOf(option), 1) : arr.push(option);
		this.value.set(arr);
		this.onChange(this.value());
	}

	isChecked(value: unknown) {
		return this.value()?.includes(value?.toString());
	}
}
