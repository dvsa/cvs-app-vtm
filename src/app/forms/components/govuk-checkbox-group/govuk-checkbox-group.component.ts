import { CommonModule } from '@angular/common';
import { Component, TemplateRef, forwardRef, input, model, output } from '@angular/core';
import { ControlValueAccessor, FormsModule, NG_VALUE_ACCESSOR } from '@angular/forms';
import { TagComponent } from '@components/tag/tag.component';
import { GovukFormGroupBaseComponent } from '@forms/components/govuk-form-group-base/govuk-form-group-base.component';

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

	// A signal form field may hold the options as one delimited string, which writeValue splits.
	value = model<unknown[] | string | null>(null);
	size = input<'small' | 'regular'>('regular');
	readonly conditionalValue = input<string>();
	readonly conditionalTemplate = input<TemplateRef<unknown> | null>(null);

	readonly options =
		input.required<
			{
				value: any;
				label: string;
			}[]
		>();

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
		const value = this.selected();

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
		return this.selected()?.includes(value?.toString());
	}

	private selected(): unknown[] | null {
		const value = this.value();
		return typeof value === 'string' ? [value] : value;
	}
}
