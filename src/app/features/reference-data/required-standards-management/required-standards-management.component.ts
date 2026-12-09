import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ButtonGroupComponent } from '@components/button-group/button-group.component';
import { ButtonComponent } from '@components/button/button.component';
import { RoleRequiredDirective } from '@directives/app-role-required/app-role-required.directive';
import {
	DefectGETRequiredStandards,
	RequiredStandard,
	RequiredStandardTaxonomySection,
} from '@dvsa/cvs-type-definitions/types/required-standards/defects/get';
import { EUVehicleCategory } from '@dvsa/cvs-type-definitions/types/v3/tech-record/enums/euVehicleCategory.enum.js';
import { GovukCheckboxGroupComponent } from '@forms/components/govuk-checkbox-group/govuk-checkbox-group.component';
import { GovukFormGroupCheckboxComponent } from '@forms/components/govuk-form-group-checkbox/govuk-form-group-checkbox.component';
import { GovukFormGroupInputComponent } from '@forms/components/govuk-form-group-input/govuk-form-group-input.component';
import { GovukFormGroupTextareaComponent } from '@forms/components/govuk-form-group-textarea/govuk-form-group-textarea.component';
import { Roles } from '@models/roles.enum';
import { HttpService } from '@services/http/http.service';
import { Subscription, combineLatest, forkJoin, startWith } from 'rxjs';

type Mode =
	| 'sections'
	| 'section-create'
	| 'section-amend'
	| 'section-delete'
	| 'sections-deleted'
	| 'standards'
	| 'standard-create'
	| 'standard-amend'
	| 'standard-delete'
	| 'standards-deleted';

interface ManagedStandard extends RequiredStandard {
	euVehicleCategories: string[];
}

interface ManagedSection extends RequiredStandardTaxonomySection {
	euVehicleCategories: string[];
	requiredStandards: ManagedStandard[];
}

function standardKey(standard: RequiredStandard) {
	// References are not unique across manuals; the API does not provide a record ID.
	return JSON.stringify([
		standard.rsNumber,
		standard.refCalculation,
		standard.requiredStandard,
		standard.additionalInfo,
		[...standard.inspectionTypes].sort(),
	]);
}

export function mergeRequiredStandardSections(data: DefectGETRequiredStandards[]): ManagedSection[] {
	const sections: ManagedSection[] = [];
	for (const manual of data) {
		for (const section of [...manual.basic, ...manual.normal]) {
			let target = sections.find(
				(item) => item.sectionNumber === section.sectionNumber && item.sectionDescription === section.sectionDescription
			);
			if (!target) {
				target = { ...section, euVehicleCategories: [], requiredStandards: [] };
				sections.push(target);
			}
			target.euVehicleCategories = [...new Set([...target.euVehicleCategories, ...manual.euVehicleCategories])];
			for (const standard of section.requiredStandards) {
				const existing = target.requiredStandards.find((item) => standardKey(item) === standardKey(standard));
				if (existing) {
					existing.euVehicleCategories = [...new Set([...existing.euVehicleCategories, ...manual.euVehicleCategories])];
				} else {
					target.requiredStandards.push({ ...standard, euVehicleCategories: [...manual.euVehicleCategories] });
				}
			}
		}
	}
	return sections.sort((current, next) =>
		current.sectionNumber.localeCompare(next.sectionNumber, 'en', { numeric: true })
	);
}

@Component({
	selector: 'app-required-standards-management',
	templateUrl: './required-standards-management.component.html',
	styleUrl: './required-standards-management.component.scss',
	imports: [
		ReactiveFormsModule,
		RouterLink,
		RoleRequiredDirective,
		ButtonComponent,
		ButtonGroupComponent,
		GovukCheckboxGroupComponent,
		GovukFormGroupInputComponent,
		GovukFormGroupTextareaComponent,
		GovukFormGroupCheckboxComponent,
	],
})
export class RequiredStandardsManagementComponent {
	private readonly route = inject(ActivatedRoute);
	private readonly http = inject(HttpService);
	private readonly destroyRef = inject(DestroyRef);
	private readonly fb = inject(FormBuilder);
	private request?: Subscription;
	readonly roles = Roles;
	readonly mode: Mode = this.route.snapshot.data['mode'];
	readonly base = '/reference-data/required-standards';
	readonly categories = Object.values(EUVehicleCategory).map((value) => ({ value, label: value.toUpperCase() }));
	readonly categoryOptions = [...this.categories]
		.sort((current, next) => current.value.localeCompare(next.value))
		.map((option) => ({ ...option, group: option.label[0] }));
	readonly search = this.fb.nonNullable.control('');
	readonly activeSearch = signal('');
	readonly sections = signal<ManagedSection[]>([]);
	readonly loading = signal(false);
	readonly error = signal('');
	readonly retryable = signal(false);
	readonly saveUnavailable = signal(false);
	readonly section = signal<ManagedSection | undefined>(undefined);
	readonly standard = signal<ManagedStandard | undefined>(undefined);
	category = '';
	sectionNumber = '';
	ref = '';

	readonly sectionForm = this.fb.group({
		euVehicleCategories: this.fb.nonNullable.control<string[]>([]),
		sectionNumber: this.fb.nonNullable.control(''),
		sectionDescription: this.fb.nonNullable.control(''),
	});
	readonly standardForm = this.fb.group({
		euVehicleCategories: this.fb.nonNullable.control<string[]>([]),
		rsNumber: this.fb.nonNullable.control(''),
		requiredStandard: this.fb.nonNullable.control(''),
		refCalculation: this.fb.nonNullable.control(''),
		additionalInfo: this.fb.nonNullable.control(false),
		basicInspection: this.fb.nonNullable.control(false),
		normalInspection: this.fb.nonNullable.control(false),
	});

	constructor() {
		combineLatest([
			this.route.paramMap,
			this.standardForm.controls.rsNumber.valueChanges.pipe(startWith(this.standardForm.controls.rsNumber.value)),
		])
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe(([params, rsNumber]) => {
				const sectionNumber = params.get('sectionNumber');
				const number = rsNumber?.trim();
				this.standardForm.controls.refCalculation.setValue(sectionNumber && number ? `${sectionNumber}.${number}` : '');
			});
		combineLatest([this.route.paramMap, this.route.queryParamMap])
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe(([params, query]) => {
				this.request?.unsubscribe();
				this.loading.set(false);
				this.error.set('');
				this.retryable.set(false);
				this.category = params.get('category') ?? query.get('category') ?? '';
				this.sectionNumber = params.get('sectionNumber') ?? '';
				this.ref = params.get('ref') ?? '';
				if (this.mode === 'section-create') {
					if (this.category && !this.categories.some(({ value }) => value === this.category)) {
						this.error.set('The vehicle category is not recognised.');
						return;
					}
					this.sectionForm.controls.euVehicleCategories.setValue(this.category ? [this.category] : []);
					return;
				}
				if (this.mode === 'sections-deleted' || this.mode === 'standards-deleted') return;
				if (this.category && this.category !== 'all' && !this.categories.some(({ value }) => value === this.category)) {
					this.error.set('The vehicle category is not recognised.');
					return;
				}
				this.load();
			});
	}

	load() {
		this.error.set('');
		this.retryable.set(false);
		this.sections.set([]);
		this.section.set(undefined);
		this.standard.set(undefined);
		this.loading.set(true);
		this.request?.unsubscribe();
		this.request = forkJoin(this.categories.map(({ value }) => this.http.fetchRequiredStandards(value)))
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe({
				next: (data) => {
					this.loading.set(false);
					const sections = mergeRequiredStandardSections(data);
					this.sections.set(sections);
					if (!this.sectionNumber) return;
					const query = this.route.snapshot.queryParamMap;
					const matches = sections.filter(
						(item) =>
							item.sectionNumber === this.sectionNumber &&
							(query.has('description')
								? item.sectionDescription === query.get('description')
								: this.category === 'all' || item.euVehicleCategories.includes(this.category))
					);
					if (matches.length !== 1) {
						this.error.set(
							matches.length
								? 'This section number is ambiguous. Select the section from the list.'
								: 'The section was not found in the available taxonomy.'
						);
						return;
					}
					const section = matches[0];
					this.section.set(section);
					this.sectionForm.setValue({
						euVehicleCategories: section.euVehicleCategories,
						sectionNumber: section.sectionNumber,
						sectionDescription: section.sectionDescription,
					});
					if (!this.ref) return;
					const standards = section.requiredStandards.filter(
						(item) =>
							item.refCalculation === this.ref &&
							(query.has('standard')
								? standardKey(item) === query.get('standard')
								: this.category === 'all' || item.euVehicleCategories.includes(this.category))
					);
					if (standards.length !== 1) {
						this.error.set(
							standards.length
								? 'This reference is ambiguous within the section.'
								: 'The required standard was not found in the available taxonomy.'
						);
						return;
					}
					const standard = standards[0];
					this.standard.set(standard);
					this.standardForm.patchValue({
						euVehicleCategories: standard.euVehicleCategories,
						rsNumber: String(standard.rsNumber),
						requiredStandard: standard.requiredStandard,
						additionalInfo: standard.additionalInfo,
						basicInspection: standard.inspectionTypes.includes('basic'),
						normalInspection: standard.inspectionTypes.includes('normal'),
					});
				},
				error: () => {
					this.loading.set(false);
					this.retryable.set(true);
					this.error.set('Required standards could not be loaded. Please try again.');
				},
			});
	}

	filterSections() {
		const term = this.activeSearch().trim().toLowerCase();
		return this.sections().filter((section) =>
			`${section.sectionNumber} ${section.sectionDescription} ${section.euVehicleCategories.join(' ')}`
				.toLowerCase()
				.includes(term)
		);
	}

	filterStandards() {
		const term = this.activeSearch().trim().toLowerCase();
		return (this.section()?.requiredStandards ?? []).filter((item) => {
			const inspections = item.inspectionTypes.length ? item.inspectionTypes : ['basic', 'normal'];
			return `${item.rsNumber} ${item.requiredStandard} ${item.refCalculation} ${item.euVehicleCategories.join(' ')} ${inspections.join(' ')} ${this.inspectionLabels(item)}`
				.toLowerCase()
				.includes(term);
		});
	}

	categoryLabels(item: ManagedSection | ManagedStandard) {
		return item.euVehicleCategories.map((category) => category.toUpperCase()).join(', ');
	}

	inspectionLabels(standard: RequiredStandard) {
		const basic = standard.inspectionTypes.includes('basic');
		const normal = standard.inspectionTypes.includes('normal');
		return basic === normal ? 'Both' : basic ? 'Basic' : 'Normal';
	}

	sectionQuery(section = this.section()) {
		return { description: section?.sectionDescription };
	}

	standardQuery(standard: ManagedStandard) {
		return { ...this.sectionQuery(), standard: standardKey(standard) };
	}

	sectionLink(sectionNumber = this.sectionNumber) {
		return [this.base, 'all', sectionNumber];
	}
}
