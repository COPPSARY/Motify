import type { Lang } from "../i18n";
import {
  GUIDED_TOOLS,
  type GuidedTool,
  type GuidedToolId,
} from "./guided-tools";

type ToolWords = Pick<GuidedTool, "title" | "tip" | "summary"> & {
  readonly reference: Pick<GuidedTool["reference"], "label" | "hint">;
  readonly placed: Pick<
    NonNullable<GuidedTool["placed"]>,
    "label" | "hint"
  > | null;
  readonly instructions: Pick<
    GuidedTool["instructions"],
    "label" | "placeholder"
  >;
  readonly formats?: Readonly<Record<string, { label: string; hint: string }>>;
};

/** Khmer words for each guided tool. Ids, looks, aspects, and limits stay with the English tool. */
const KM: Partial<Record<GuidedToolId, ToolWords>> = {
  "product-walkthrough": {
    title: "បង្ហាញរបៀបប្រើកម្មវិធី",
    tip: "រូបអេក្រង់ → វីដេអូ",
    summary: "ប្តូររូបអេក្រង់កម្មវិធី ទៅជាវីដេអូបង្ហាញរបៀបប្រើ។",
    reference: {
      label: "រូបអេក្រង់កម្មវិធី",
      hint: "តាមលំដាប់ដែលអ្នកចង់បង្ហាញ។ យើងគូរគ្រប់ធាតុឡើងវិញ ហើយធ្វើចលនា។",
    },
    placed: { label: "រូបភាព", hint: "រូបថត ឬរូបភាព ដែលបង្ហាញដូចដើម។" },
    instructions: {
      label: "ការណែនាំបន្ថែម",
      placeholder: "ឧ. ផ្តោតលើជំហានចែករំលែក ហើយឱ្យមានភាពរស់រវើក",
    },
  },
  "product-launch": {
    title: "ដាក់លក់ផលិតផលថ្មី",
    tip: "រូបថត → វីដេអូដាក់លក់",
    summary: "ប្រកាសផលិតផលថ្មី ដោយបង្ហាញវាពេលកំពុងប្រើ។",
    reference: {
      label: "រូបអេក្រង់ ឬរូបគំរូរចនាប័ទ្ម",
      hint: "យើងគូរឡើងវិញ ឬយករចនាប័ទ្មពីរូបទាំងនេះ។ វាមិនត្រូវបង្ហាញដូចដើមទេ។",
    },
    placed: { label: "រូបថតផលិតផល", hint: "បង្ហាញដូចដើម មិនគូរឡើងវិញទេ។" },
    instructions: {
      label: "ការណែនាំបន្ថែម",
      placeholder: "ឧ. ចេញលក់ថ្ងៃទី 1 ធ្នូ បញ្ចប់ដោយទំព័រ Facebook របស់យើង",
    },
  },
  "social-ad": {
    title: "វីដេអូផ្សាយពាណិជ្ជកម្ម",
    tip: "ប្រូម៉ូសិន → វីដេអូផ្សាយ",
    summary:
      "វីដេអូខ្លីទាក់ទាញ សម្រាប់ការបញ្ចុះតម្លៃ ប្រូម៉ូសិន ឬផលិតផលរបស់អ្នក។",
    formats: {
      scenes: { label: "ច្រើនឈុត", hint: "កាត់ឈុតលឿនៗ" },
      poster: { label: "1 ឈុត", hint: "ប៉ូស្ទ័រមានចលនា" },
    },
    reference: {
      label: "រូបគំរូរចនាប័ទ្ម",
      hint: "យើងយករចនាប័ទ្មពីរូបទាំងនេះ។ វាមិនត្រូវបង្ហាញដូចដើមទេ។",
    },
    placed: { label: "រូបថតផលិតផល", hint: "បង្ហាញដូចដើម មិនគូរឡើងវិញទេ។" },
    instructions: {
      label: "ការណែនាំបន្ថែម",
      placeholder: "ឧ. បញ្ចុះតម្លៃ ៣០% គ្រប់ទំនិញ ថ្ងៃទី ២០–៣១ ធ្នូ",
    },
  },
  story: {
    title: "រឿងគំនូរជីវចល",
    tip: "គំនិត → រឿងខ្លី",
    summary: "រឿងគំនូរជីវចលខ្លីមួយ មិនចាំបាច់មានពាក្យ។",
    reference: {
      label: "តួអង្គ ឬរចនាប័ទ្មដែលអ្នកចូលចិត្ត",
      hint: "គំនូរ ឬរូបភាពតាមរចនាប័ទ្មដែលអ្នកចង់បាន។ វាមិនត្រូវបង្ហាញដូចដើមទេ។",
    },
    placed: {
      label: "រូបភាពដែលត្រូវបង្ហាញ",
      hint: "របស់ពិតដែលរឿងនិយាយពី ដូចជាក្របសៀវភៅ។ បង្ហាញដូចដើម។",
    },
    instructions: {
      label: "រឿងនិយាយពីអ្វី?",
      placeholder:
        "ឧ. ទូកក្រដាសតូចមួយ ព្យាយាមទៅដល់ព្រះច័ន្ទ ហើយបែរជារកឃើញសមុទ្រ",
    },
  },
  holiday: {
    title: "ជូនពរបុណ្យ",
    tip: "បុណ្យ → វីដេអូជូនពរ",
    summary: "ជូនពរអតិថិជនរបស់អ្នកក្នុងឱកាសបុណ្យ ក្នុងនាមម៉ាករបស់អ្នក។",
    reference: {
      label: "រូបគំរូរចនាប័ទ្ម",
      hint: "យើងយករចនាប័ទ្មពីរូបទាំងនេះ។ វាមិនត្រូវបង្ហាញដូចដើមទេ។",
    },
    placed: {
      label: "រូបថត",
      hint: "ហាង ក្រុមការងារ ឬផលិតផលរបស់អ្នក បង្ហាញដូចដើម។",
    },
    instructions: {
      label: "បុណ្យអ្វី ហើយជូនពរអ្វី?",
      placeholder:
        "ឧ. បុណ្យចូលឆ្នាំខ្មែរ ជូនពរអតិថិជនឱ្យបានពុទ្ធពរទាំងបួនប្រការ",
    },
  },
  event: {
    title: "អញ្ជើញចូលរួមកម្មវិធី",
    tip: "កម្មវិធី → វីដេអូអញ្ជើញ",
    summary: "អញ្ជើញមនុស្សមកចូលរួមបុណ្យ ការបើកហាង ឬថ្ងៃបញ្ចុះតម្លៃរបស់អ្នក។",
    reference: {
      label: "រូបគំរូរចនាប័ទ្ម",
      hint: "យើងយករចនាប័ទ្មពីរូបទាំងនេះ។ វាមិនត្រូវបង្ហាញដូចដើមទេ។",
    },
    placed: {
      label: "រូបថតកម្មវិធី",
      hint: "ទីកន្លែង ហ្វូងមនុស្ស ឬកម្មវិធីឆ្នាំមុន បង្ហាញដូចដើម។",
    },
    instructions: {
      label: "កម្មវិធីអ្វី ពេលណា នៅឯណា?",
      placeholder:
        "ឧ. បុណ្យអុំទូក ថ្ងៃទី ១៤–១៦ វិច្ឆិកា បញ្ចុះ ១០% នៅហាងកាហ្វេមាត់ទន្លេ",
    },
  },
};

/** The tool in the interface language. The request sent to the AI keeps the tool id, not these words. */
export function localizeTool(tool: GuidedTool, lang: Lang): GuidedTool {
  if (lang !== "km") return tool;
  const words = KM[tool.id];
  if (!words) return tool;
  return {
    ...tool,
    title: words.title,
    tip: words.tip,
    summary: words.summary,
    reference: { ...tool.reference, ...words.reference },
    placed:
      tool.placed && words.placed
        ? { ...tool.placed, ...words.placed }
        : tool.placed,
    instructions: { ...tool.instructions, ...words.instructions },
    formats: tool.formats?.map((option) => ({
      ...option,
      ...(words.formats?.[option.format] ?? {}),
    })),
  };
}

export function localizedTools(lang: Lang): readonly GuidedTool[] {
  return GUIDED_TOOLS.map((tool) => localizeTool(tool, lang));
}
