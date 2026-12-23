import { Tabs } from '@/components/ui';
import type { TabItem } from '@/components/ui';
import {
  DELOAD_BOXES,
  MACRO_CARDS,
  PERUVIAN_MENU_ROWS,
  SUPPLEMENT_BOXES,
} from '@/data/plan/nutricion';
import type { GuideBoxData } from '@/data/plan/nutricion';

const boxBorderClass: Record<GuideBoxData['accent'], string> = {
  teal: 'border-l-teal',
  coral: 'border-l-coral',
  navy: 'border-l-navy',
};

function GuideBoxGrid({ boxes }: { boxes: readonly GuideBoxData[] }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {boxes.map((box) => (
        <section
          key={box.title}
          className={`bg-bg border-border rounded-xl border border-l-4 p-4 sm:p-5 ${boxBorderClass[box.accent]}`}
        >
          <h2 className="text-navy text-base font-extrabold">{box.title}</h2>
          <ul className="mt-3 list-disc space-y-2.5 pl-5 text-sm leading-relaxed">
            {box.items.map((item) => (
              <li key={item.lead}>
                <strong className="text-navy">{item.lead}</strong> {item.body}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function NutricionTabs() {
  const tabItems: TabItem[] = [
    {
      id: 'menu',
      label: '🇵🇪 Menú Peruano (Sierra y Costa)',
      content: (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {MACRO_CARDS.map((card) => (
              <div
                key={card.label}
                className={`rounded-xl border-[1.5px] p-3.5 ${
                  card.highlight ? 'border-teal bg-[#F0FDFA]' : 'bg-bg border-border'
                }`}
              >
                <div className="text-muted text-xs font-bold tracking-wide uppercase">
                  {card.label}
                </div>
                <div className="text-navy mt-1 text-lg font-extrabold">{card.value}</div>
                <div className="text-muted mt-1 text-xs leading-snug">{card.subtitle}</div>
              </div>
            ))}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="hidden md:table-header-group">
                <tr className="bg-navy text-white">
                  <th className="border border-slate-700 px-3 py-2.5 font-bold">Día / Contexto</th>
                  <th className="border border-slate-700 px-3 py-2.5 font-bold">Desayuno</th>
                  <th className="border border-slate-700 px-3 py-2.5 font-bold">Almuerzo</th>
                  <th className="border border-slate-700 px-3 py-2.5 font-bold">
                    Pre / Post Entreno
                  </th>
                  <th className="border border-slate-700 px-3 py-2.5 font-bold">Cena Ligera</th>
                </tr>
              </thead>
              <tbody className="block space-y-3 md:table-row-group md:space-y-0">
                {PERUVIAN_MENU_ROWS.map((row) => (
                  <tr
                    key={row.dayLabel}
                    className={`border-border block rounded-xl border p-3 md:table-row md:rounded-none md:p-0 ${
                      row.isCoast ? 'bg-[#F0F9FF]' : 'bg-card even:md:bg-bg'
                    }`}
                  >
                    <td className="border-border block pb-2 md:table-cell md:border md:px-3 md:py-2.5 md:align-top">
                      <strong className="text-navy font-extrabold">{row.dayLabel}</strong>{' '}
                      <span className="text-xs font-semibold text-slate-600">· {row.context}</span>
                    </td>
                    <td
                      data-label="Desayuno"
                      className="border-border block py-1.5 md:table-cell md:border md:px-3 md:py-2.5 md:align-top"
                    >
                      <span className="mr-1.5 text-xs font-bold text-slate-600 uppercase md:hidden">
                        Desayuno:
                      </span>
                      {row.breakfast}
                    </td>
                    <td
                      data-label="Almuerzo"
                      className="border-border block py-1.5 md:table-cell md:border md:px-3 md:py-2.5 md:align-top"
                    >
                      <span className="mr-1.5 text-xs font-bold text-slate-600 uppercase md:hidden">
                        Almuerzo:
                      </span>
                      {row.lunch}
                    </td>
                    <td
                      data-label="Pre / Post Entreno"
                      className="border-border block py-1.5 md:table-cell md:border md:px-3 md:py-2.5 md:align-top"
                    >
                      <span className="mr-1.5 text-xs font-bold text-slate-600 uppercase md:hidden">
                        Pre / Post Entreno:
                      </span>
                      {row.periWorkout}
                    </td>
                    <td
                      data-label="Cena Ligera"
                      className="border-border block pt-1.5 md:table-cell md:border md:px-3 md:py-2.5 md:align-top"
                    >
                      <span className="mr-1.5 text-xs font-bold text-slate-600 uppercase md:hidden">
                        Cena Ligera:
                      </span>
                      {row.dinner}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ),
    },
    {
      id: 'supl',
      label: '💊 Proteína Hidrolizada + Creatina',
      content: <GuideBoxGrid boxes={SUPPLEMENT_BOXES} />,
    },
    {
      id: 'descargas',
      label: '💆‍♂️ Descargas Musculares y Deloads',
      content: <GuideBoxGrid boxes={DELOAD_BOXES} />,
    },
  ];

  return (
    <Tabs
      ariaLabel="Secciones del plan nutricional y descargas"
      defaultTabId="menu"
      items={tabItems}
    />
  );
}
