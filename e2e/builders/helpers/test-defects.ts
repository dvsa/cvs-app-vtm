import type { DefectDetailsSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';

export function registrationPlateDefect({ prs = false }: { prs?: boolean } = {}): DefectDetailsSchema {
	return {
		imNumber: 1,
		imDescription: 'Registration Plate',
		itemNumber: 1,
		itemDescription: 'A registration plate:',
		deficiencyRef: '1.1.a',
		deficiencyId: 'a',
		deficiencySubId: null,
		deficiencyCategory: 'major',
		deficiencyText: 'missing.',
		stdForProhibition: false,
		prs,
		prohibitionIssued: false,
		additionalInformation: {
			location: {
				vertical: null,
				horizontal: null,
				lateral: null,
				longitudinal: 'front',
				rowNumber: null,
				seatNumber: null,
				axleNumber: null,
			},
			notes: 'Front registration plate missing',
		},
		metadata: { category: { additionalInfo: { location: { longitudinal: ['front', 'rear'] }, notes: false } } },
	};
}

export function trailerCouplingDefect(prs = false): DefectDetailsSchema {
	return {
		imNumber: 11,
		imDescription: 'Vehicle to Trailer Coupling',
		itemNumber: 1,
		itemDescription:
			'A drawing hitch, bar, hook, eye, ball or ball socket; or a fifth wheel king pin and its mounting or a turntable which:',
		deficiencyRef: '11.1.a.i',
		deficiencyId: 'a',
		deficiencySubId: 'i',
		deficiencyCategory: 'major',
		deficiencyText: 'is excessively worn.',
		stdForProhibition: false,
		prs,
		prohibitionIssued: false,
		additionalInformation: {
			location: {
				vertical: null,
				horizontal: null,
				lateral: null,
				longitudinal: null,
				rowNumber: null,
				seatNumber: null,
				axleNumber: null,
			},
			notes: 'Trailer coupling excessively worn',
		},
		metadata: { category: { additionalInfo: { location: {}, notes: false } } },
	};
}

export function brakePerformanceDefect(): DefectDetailsSchema {
	return {
		imNumber: 71,
		imDescription: 'Service Brake Performance',
		itemNumber: 1,
		itemDescription: 'All Roller Brake Test Machines:',
		deficiencyRef: '71.1.a',
		deficiencyId: 'a',
		deficiencySubId: null,
		deficiencyCategory: 'major',
		deficiencyText: 'A brake on any wheel binding.',
		stdForProhibition: false,
		prs: false,
		prohibitionIssued: false,
		additionalInformation: {
			location: {
				vertical: null,
				horizontal: null,
				lateral: 'nearside',
				longitudinal: null,
				rowNumber: null,
				seatNumber: null,
				axleNumber: 1,
			},
			notes: 'Brake binding on axle 1',
		},
		metadata: { category: { additionalInfo: { location: {}, notes: false } } },
	};
}
