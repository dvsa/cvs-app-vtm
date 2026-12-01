import { type APIRequestContext, expect } from '@playwright/test';

export interface TestTypeSelection {
	id: string;
	name: string;
	taxonomy: string[];
	typeOfTest?: string;
}

interface TaxonomyNode {
	id?: string | number;
	name?: string;
	testTypeName?: string;
	typeOfTest?: string;
	nextTestTypesOrCategories?: TaxonomyNode[] | null;
}

function isTaxonomyNode(value: unknown): value is TaxonomyNode {
	if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
	if ('id' in value && typeof value.id !== 'string' && typeof value.id !== 'number') return false;
	if ('name' in value && typeof value.name !== 'string') return false;
	if ('testTypeName' in value && typeof value.testTypeName !== 'string') return false;
	if ('typeOfTest' in value && typeof value.typeOfTest !== 'string') return false;
	if (
		'nextTestTypesOrCategories' in value &&
		value.nextTestTypesOrCategories !== null &&
		(!Array.isArray(value.nextTestTypesOrCategories) || !value.nextTestTypesOrCategories.every(isTaxonomyNode))
	) {
		return false;
	}
	return true;
}

function findTestTypes(
	nodes: TaxonomyNode[],
	matches: (id: string, name: string) => boolean,
	path: string[] = []
): TestTypeSelection[] {
	const found: TestTypeSelection[] = [];
	for (const node of nodes) {
		const label = node.name ?? node.testTypeName;
		const taxonomy = label ? [...path, label] : path;
		const name = node.testTypeName ?? label;
		if (node.id !== undefined && name && matches(String(node.id), name)) {
			if (!taxonomy.length) throw new Error(`Test type ${node.id} is missing its taxonomy labels.`);
			found.push({ id: String(node.id), name, taxonomy, typeOfTest: node.typeOfTest });
		}
		found.push(...findTestTypes(node.nextTestTypesOrCategories ?? [], matches, taxonomy));
	}
	return found;
}

async function getTestTypeTaxonomy(
	request: APIRequestContext,
	apiConfig: { baseURL: string; accessToken: string },
	typeOfTest: string
): Promise<TaxonomyNode[]> {
	const response = await request.get(`${apiConfig.baseURL}/test-types`, {
		headers: { Authorization: `Bearer ${apiConfig.accessToken}` },
		params: { typeOfTest },
	});
	expect(response.status(), `Loading ${typeOfTest} test-type taxonomy`).toBe(200);
	const data: unknown = await response.json();
	if (!Array.isArray(data) || !data.every(isTaxonomyNode)) {
		throw new Error(`${typeOfTest} test-type taxonomy must be an array of taxonomy nodes.`);
	}
	return data;
}

export async function getTestTypeById(
	request: APIRequestContext,
	apiConfig: { baseURL: string; accessToken: string },
	typeOfTest: string,
	id: string
): Promise<TestTypeSelection> {
	const nodes = await getTestTypeTaxonomy(request, apiConfig, typeOfTest);
	const testType = findTestTypes(nodes, (candidateId) => candidateId === id)[0];
	if (!testType) throw new Error(`${typeOfTest} test type ${id} was not present in the live taxonomy.`);
	return testType;
}

export async function getTestTypeByName(
	request: APIRequestContext,
	apiConfig: { baseURL: string; accessToken: string },
	typeOfTest: string,
	name: string
): Promise<TestTypeSelection> {
	const nodes = await getTestTypeTaxonomy(request, apiConfig, typeOfTest);
	const testTypes = findTestTypes(nodes, (_id, candidateName) => candidateName === name);
	if (testTypes.length !== 1) {
		throw new Error(`Expected one ${typeOfTest} test type named "${name}", found ${testTypes.length}.`);
	}
	return testTypes[0];
}
