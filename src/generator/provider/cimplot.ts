import type { EnumBinding } from "../enum.ts";
import type { FunctionBinding } from "../function.ts";
import type { StructBinding } from "../struct.ts";
import type { TypedefBinding } from "../typedef.ts";

export interface CImPlotDefinitionArgument {
    name: string;
    type: string;
}

export interface CImPlotDefinition {
    argsT?: CImPlotDefinitionArgument[];
    cimguiname: string;
    constructor?: boolean;
    defaults?: Record<string, string>;
    destructor?: boolean;
    funcname: string;
    location: string;
    namespace?: string;
    ov_cimguiname: string;
    ret?: string;
    stname?: string;
}

export interface CImPlotDefinitions {
    [name: string]: CImPlotDefinition[];
}

export interface CImPlotStructField {
    name: string;
    type: string;
}

function getFieldName(name: string): string {
    const arrayIndex = name.indexOf("[");
    return arrayIndex === -1 ? name : name.slice(0, arrayIndex);
}

export interface CImPlotStructsAndEnums {
    enumtypes: Record<string, string>;
    enums: Record<string, { calc_value: number; name: string }[]>;
    locations: Record<string, string>;
    structs: Record<string, CImPlotStructField[]>;
}

export interface CImPlotTypedefs {
    [name: string]: string;
}

function normalizeType(type: string): string {
    return type
        .replaceAll("ImVec2_c", "ImVec2")
        .replaceAll("ImVec4_c", "ImVec4")
        .replaceAll("ImPlotPoint_c", "ImPlotPoint")
        .replaceAll("ImPlotRect_c", "ImPlotRect");
}

function getDefaultValue(
    defaults: Record<string, string> | undefined,
    argumentName: string,
): string | undefined {
    return defaults?.[argumentName];
}

export function mapCImPlotTypedefs(
    typedefs: CImPlotTypedefs,
    structsAndEnums: CImPlotStructsAndEnums,
): TypedefBinding[] {
    return Object.entries(typedefs)
        .filter(([name]) => structsAndEnums.locations[name]?.startsWith("implot:"))
        .map(([name, declaration]) => ({
            name,
            declaration: declaration.replace(/;$/, ""),
        }));
}

export function mapCImPlotEnums(structsAndEnums: CImPlotStructsAndEnums): EnumBinding[] {
    return Object.entries(structsAndEnums.enums)
        .filter(([name]) => structsAndEnums.locations[name]?.startsWith("implot:"))
        .map(([name, fields]) => ({
            name,
            fields: fields.map((field) => ({
                name: field.name,
                value: field.calc_value,
            })),
        }));
}

export function mapCImPlotStructs(
    definitions: CImPlotDefinitions,
    structsAndEnums: CImPlotStructsAndEnums,
): StructBinding[] {
    const methods = mapCImPlotFunctions(definitions, (definition) => definition.stname !== "");

    return Object.entries(structsAndEnums.structs)
        .filter(([name]) => structsAndEnums.locations[name]?.startsWith("implot:"))
        .map(([name, fields]) => ({
            name,
            fields: fields.map((field) => ({
                name: getFieldName(field.name),
                nativeName: getFieldName(field.name),
                type: field.type,
            })),
            methods: methods
                .filter((method) => method.name.startsWith(`${name}_`))
                .map((method) => ({
                    ...method,
                    nativeName: `self->${method.nativeName}`,
                })),
        }));
}

export function mapCImPlotFunctions(
    definitions: CImPlotDefinitions,
    predicate?: (definition: CImPlotDefinition) => boolean,
): FunctionBinding[] {
    return Object.values(definitions)
        .flatMap((overloads) =>
            overloads
                .filter((definition) => (predicate ? predicate(definition) : true))
                .filter(
                    (definition) => definition.constructor !== true && definition.destructor !== true,
                )
                .map((definition) => ({
                    name: definition.ov_cimguiname,
                    nativeName:
                        definition.stname && definition.stname.length > 0
                            ? definition.funcname
                            : `${definition.namespace}::${definition.funcname}`,
                    arguments: (definition.argsT ?? []).map((argument) => ({
                        name: argument.name,
                        type: normalizeType(argument.type),
                        defaultValue: getDefaultValue(definition.defaults, argument.name),
                    })),
                    returnType: normalizeType(definition.ret ?? "void"),
                })),
        )
        .filter((definition) => definition.name.startsWith("ImPlot_"));
}
