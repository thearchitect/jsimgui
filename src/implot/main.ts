import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { getEnumCodeTs } from "../generator/enum.ts";
import { getFunctionCodeTs } from "../generator/function.ts";
import { getFunctionCodeCpp } from "../generator/function-cpp.ts";
import type { GeneratorConfig, GeneratorContext } from "../generator/config.ts";
import {
    mapCImPlotEnums,
    mapCImPlotFunctions,
    mapCImPlotStructs,
    mapCImPlotTypedefs,
    type CImPlotDefinitions,
    type CImPlotStructsAndEnums,
    type CImPlotTypedefs,
} from "../generator/provider/cimplot.ts";
import { getStructCodeTs } from "../generator/struct.ts";
import { getStructCodeCpp } from "../generator/struct-cpp.ts";
import { getTypedefCodeTs } from "../generator/typedef.ts";

const VALUE_STRUCTS = new Set(["ImPlotPoint", "ImPlotRange", "ImPlotRect", "ImPlotSpec"]);
const UNSUPPORTED_TYPES = new Set([
    "const char* const[]",
    "ImPlotFormatter",
    "ImPlotGetter",
    "ImPlotPoint_getter",
    "ImPlotTransform",
    "va_list",
    "...",
    "ImGuiContext*",
    "ImVec4*",
    "const ImVec4*",
]);

function isSupportedType(type: string | undefined): boolean {
    if (!type) {
        return true;
    }

    return !UNSUPPORTED_TYPES.has(type);
}

function isSupportedFunction(
    // biome-ignore lint/suspicious/noExplicitAny: metadata is loosely shaped
    function_: any,
): boolean {
    const arguments_ = function_.arguments ?? [];

    if (!isSupportedType(function_.returnType)) {
        return false;
    }

    return arguments_.every((argument: { type?: string }) => isSupportedType(argument.type));
}

function getConstantsTs(): string {
    return ['Version: "0.18 WIP",', "VersionNum: 1801,", "AUTO: -1,", "AUTO_COL: new ImVec4(0, 0, 0, -1),"].join("\n");
}

function getEnumTypeAliasesTs(enums: { name: string }[]): string {
    return enums
        .map((enum_) => {
            const name = enum_.name.endsWith("_") ? enum_.name.slice(0, -1) : enum_.name;
            return `export type ${name} = number;\n`;
        })
        .join("");
}

function getValueStructsTs(): string {
    return [
        "export class ImPlotContext extends ReferenceStruct {}",
        "export class ImPlotPoint extends ValueStruct {",
        "x: number;",
        "y: number;",
        "constructor(x: number = 0, y: number = 0) {",
        "    super();",
        "    this.x = x;",
        "    this.y = y;",
        "}",
        "static From(obj: { x: number; y: number; }): ImPlotPoint {",
        "    return new ImPlotPoint(obj.x, obj.y);",
        "}",
        "}",
        "export class ImPlotRange extends ValueStruct {",
        "Min: number;",
        "Max: number;",
        "constructor(Min: number = 0, Max: number = 0) {",
        "    super();",
        "    this.Min = Min;",
        "    this.Max = Max;",
        "}",
        "static From(obj: { Min: number; Max: number; }): ImPlotRange {",
        "    return new ImPlotRange(obj.Min, obj.Max);",
        "}",
        "}",
        "export class ImPlotRect extends ValueStruct {",
        "X: ImPlotRange;",
        "Y: ImPlotRange;",
        "constructor(X: ImPlotRange = new ImPlotRange(), Y: ImPlotRange = new ImPlotRange()) {",
        "    super();",
        "    this.X = X;",
        "    this.Y = Y;",
        "}",
        "static From(obj: { X: { Min: number; Max: number; }; Y: { Min: number; Max: number; }; }): ImPlotRect {",
        "    return new ImPlotRect(ImPlotRange.From(obj.X), ImPlotRange.From(obj.Y));",
        "}",
        "}",
        "export class ImPlotSpec extends ValueStruct {",
        "LineColor: ImVec4;",
        "LineWeight: number;",
        "FillColor: ImVec4;",
        "FillAlpha: number;",
        "Marker: ImPlotMarker;",
        "MarkerSize: number;",
        "MarkerLineColor: ImVec4;",
        "MarkerFillColor: ImVec4;",
        "Size: number;",
        "Offset: number;",
        "Stride: number;",
        "Flags: ImPlotItemFlags;",
        "constructor(",
        "    LineColor: ImVec4 = new ImVec4(0, 0, 0, -1),",
        "    LineWeight: number = -1,",
        "    FillColor: ImVec4 = new ImVec4(0, 0, 0, -1),",
        "    FillAlpha: number = -1,",
        "    Marker: ImPlotMarker = -1,",
        "    MarkerSize: number = -1,",
        "    MarkerLineColor: ImVec4 = new ImVec4(0, 0, 0, -1),",
        "    MarkerFillColor: ImVec4 = new ImVec4(0, 0, 0, -1),",
        "    Size: number = -1,",
        "    Offset: number = 0,",
        "    Stride: number = -1,",
        "    Flags: ImPlotItemFlags = 0,",
        ") {",
        "    super();",
        "    this.LineColor = LineColor;",
        "    this.LineWeight = LineWeight;",
        "    this.FillColor = FillColor;",
        "    this.FillAlpha = FillAlpha;",
        "    this.Marker = Marker;",
        "    this.MarkerSize = MarkerSize;",
        "    this.MarkerLineColor = MarkerLineColor;",
        "    this.MarkerFillColor = MarkerFillColor;",
        "    this.Size = Size;",
        "    this.Offset = Offset;",
        "    this.Stride = Stride;",
        "    this.Flags = Flags;",
        "}",
        "static From(obj: ImPlotSpec): ImPlotSpec {",
        "    return new ImPlotSpec(",
        "        ImVec4.From(obj.LineColor),",
        "        obj.LineWeight,",
        "        ImVec4.From(obj.FillColor),",
        "        obj.FillAlpha,",
        "        obj.Marker,",
        "        obj.MarkerSize,",
        "        ImVec4.From(obj.MarkerLineColor),",
        "        ImVec4.From(obj.MarkerFillColor),",
        "        obj.Size,",
        "        obj.Offset,",
        "        obj.Stride,",
        "        obj.Flags,",
        "    );",
        "}",
        "}",
    ].join("\n");
}

function getValueStructsCpp(): string {
    return [
        'bind_struct<ImPlotContext>("ImPlotContext");',
        'emscripten::value_object<ImPlotPoint>("ImPlotPoint")',
        '.field("x", &ImPlotPoint::x)',
        '.field("y", &ImPlotPoint::y)',
        ";",
        'emscripten::value_object<ImPlotRange>("ImPlotRange")',
        '.field("Min", &ImPlotRange::Min)',
        '.field("Max", &ImPlotRange::Max)',
        ";",
        'emscripten::value_object<ImPlotRect>("ImPlotRect")',
        '.field("X", &ImPlotRect::X)',
        '.field("Y", &ImPlotRect::Y)',
        ";",
        'emscripten::value_object<ImPlotSpec>("ImPlotSpec")',
        '.field("LineColor", &ImPlotSpec::LineColor)',
        '.field("LineWeight", &ImPlotSpec::LineWeight)',
        '.field("FillColor", &ImPlotSpec::FillColor)',
        '.field("FillAlpha", &ImPlotSpec::FillAlpha)',
        '.field("Marker", &ImPlotSpec::Marker)',
        '.field("MarkerSize", &ImPlotSpec::MarkerSize)',
        '.field("MarkerLineColor", &ImPlotSpec::MarkerLineColor)',
        '.field("MarkerFillColor", &ImPlotSpec::MarkerFillColor)',
        '.field("Size", &ImPlotSpec::Size)',
        '.field("Offset", &ImPlotSpec::Offset)',
        '.field("Stride", &ImPlotSpec::Stride)',
        '.field("Flags", &ImPlotSpec::Flags)',
        ";",
    ].join("\n");
}

export function generateImPlotBindings(): void {
    const definitions = JSON.parse(
        readFileSync("./third_party/cimplot/generator/output/definitions.json", "utf-8"),
    ) as CImPlotDefinitions;
    const structsAndEnums = JSON.parse(
        readFileSync("./third_party/cimplot/generator/output/structs_and_enums.json", "utf-8"),
    ) as CImPlotStructsAndEnums;
    const typedefs = JSON.parse(
        readFileSync("./third_party/cimplot/generator/output/typedefs_dict.json", "utf-8"),
    ) as CImPlotTypedefs;

    const config: GeneratorConfig = {
        functions: {
            ImPlot_GetInputMap: {
                override: {
                    ts: [
                        "    GetInputMap(): ImPlotInputMap {\n",
                        "        return ImPlotInputMap.From(Mod.export.ImPlot_GetInputMap());\n",
                        "    },\n",
                    ],
                    cpp: [
                        'bind_fn("ImPlot_GetInputMap", []() -> ImPlotInputMap* {\n',
                        "    return &ImPlot::GetInputMap();\n",
                        "}, rvp_ref{});\n",
                        "\n",
                    ],
                },
            },
            ImPlot_GetStyle: {
                override: {
                    ts: [
                        "    GetStyle(): ImPlotStyle {\n",
                        "        return ImPlotStyle.From(Mod.export.ImPlot_GetStyle());\n",
                        "    },\n",
                    ],
                    cpp: [
                        'bind_fn("ImPlot_GetStyle", []() -> ImPlotStyle* {\n',
                        "    return &ImPlot::GetStyle();\n",
                        "}, rvp_ref{});\n",
                        "\n",
                    ],
                },
            },
            ImPlot_ShowDemoWindow: {
                exclude: true,
            },
        },
        structs: {
            ImPlotContext: {
                opaque: true,
            },
            ImPlotStyle: {
                fields: {
                    Colors: {
                        name: "Colors",
                        exclude: false,
                        override: {
                            ts: [
                                "    get Colors(): ImVec4[] {\n",
                                "        return this.ptr.get_Colors();\n",
                                "    }\n",
                                "\n",
                                "    set Colors(v: ImVec4[]) {\n",
                                "        this.ptr.set_Colors(v);\n",
                                "    }\n",
                                "\n",
                            ],
                            cpp: [
                                '.function("get_Colors", override([](const ImPlotStyle* self){\n',
                                "    auto obj = emscripten::val::array();\n",
                                "    for (auto i = 0; i < ImPlotCol_COUNT; i++) {\n",
                                "        obj.set(i, self->Colors[i]);\n",
                                "    }\n",
                                "    return obj;\n",
                                "}), rvp_ref{}, allow_raw_ptrs{})\n",
                                "\n",
                                '.function("set_Colors", override([](ImPlotStyle* self, js_val value){\n',
                                "    for (auto i = 0; i < ImPlotCol_COUNT; i++) {\n",
                                "        self->Colors[i] = value[i].as<ImVec4>();\n",
                                "    }\n",
                                "}), allow_raw_ptrs{})\n",
                                "\n",
                            ],
                        },
                    },
                },
            },
        },
    };

    const context: GeneratorContext = { config };

    const mappedTypedefs = mapCImPlotTypedefs(typedefs, structsAndEnums).filter(() => false);
    const mappedEnums = mapCImPlotEnums(structsAndEnums);
    const mappedStructs = mapCImPlotStructs(definitions, structsAndEnums)
        .filter((struct) => !VALUE_STRUCTS.has(struct.name))
        .map((struct) => ({
            ...struct,
            methods: struct.methods.filter(isSupportedFunction),
        }));
    const mappedFunctions = mapCImPlotFunctions(
        definitions,
        (definition) => definition.location.startsWith("implot:") && definition.namespace === "ImPlot",
    ).filter(isSupportedFunction);

    const typedefCodeTs = mappedTypedefs.map((typedef) => getTypedefCodeTs(context, typedef)).join("");
    const enumTypeAliasesTs = getEnumTypeAliasesTs(mappedEnums);
    const enumCodeTs = mappedEnums.map((enum_) => getEnumCodeTs(context, enum_, "ImPlot")).join("");
    const structCodeTs = mappedStructs.map((struct) => getStructCodeTs(context, struct)).join("");
    const functionCodeTs = mappedFunctions
        .map((function_) => getFunctionCodeTs(context, function_, "ImPlot_", false))
        .join("");

    const ts = [
        "import { Mod, ValueStruct, ReferenceStruct } from './core.js';\n",
        "import { ImDrawList, ImTextureRef, ImVec2, ImVec4 } from './imgui.js';\n",
        "import type { ImGuiDragDropFlags, ImGuiID, ImGuiMouseButton, ImU32 } from './imgui.js';\n",
        typedefCodeTs,
        enumTypeAliasesTs,
        "\n",
        getValueStructsTs(),
        "\n",
        structCodeTs,
        "export const ImPlot = {\n",
        getConstantsTs(),
        "\n",
        enumCodeTs,
        functionCodeTs,
        "};\n",
    ].join("");

    const structCodeCpp = mappedStructs.map((struct) => getStructCodeCpp(context, struct)).join("");
    const functionCodeCpp = mappedFunctions
        .map((function_) => getFunctionCodeCpp(context, function_, false))
        .join("");

    const cpp = [
        "#include <util.hpp>\n",
        "\n",
        "#include <implot.h>\n",
        "#include <implot_internal.h>\n",
        "\n",
        "static auto const IMPLOT = bindings([]() {\n",
        getValueStructsCpp(),
        "\n",
        structCodeCpp,
        "\n",
        functionCodeCpp,
        "});\n",
        "\n",
    ].join("");

    mkdirSync("./bindgen/ts", { recursive: true });
    mkdirSync("./bindgen/cpp", { recursive: true });
    writeFileSync("./bindgen/ts/implot.ts", ts);
    writeFileSync("./bindgen/cpp/implot.cpp", cpp);
}
