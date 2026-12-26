import { Fragment, useId } from "react";
import { PolarisSelect } from "./polaris";
import { SearchSelect } from "./SearchSelect";
import {
  canHaveAll,
  emptyCondition,
  RULE_FIELDS,
  type RuleCondition,
  type RuleField,
  type RuleGroup,
  type RuleOp,
  type RuleValue,
} from "./productContent";

type Values = { type: string[]; vendor: string[]; tag: string[] };
type Picked = { id: string; title: string }[] | undefined | null;

/** What each choice reads like for a field: "Collection in any of", "Product tag has none of". */
const OPS: Record<RuleField, { value: RuleOp; label: string }[]> = {
  collection: [
    { value: "any", label: "is any of" },
    { value: "all", label: "is all of" },
    { value: "not", label: "is not" },
  ],
  tag: [
    { value: "any", label: "has any of" },
    { value: "all", label: "has all of" },
    { value: "not", label: "has none of" },
  ],
  type: [
    { value: "any", label: "is" },
    { value: "not", label: "is not" },
  ],
  vendor: [
    { value: "any", label: "is" },
    { value: "not", label: "is not" },
  ],
};
const fieldLabel = (field: RuleField) => RULE_FIELDS.find((item) => item.value === field)?.label ?? field;

/**
 * "Applies to" for rule rows (user, 2026-12-26): groups of conditions.
 * In a group every condition must hold (and), one condition per field; groups are
 * alternatives (or). So every combination a merchant can build can also match.
 */
export function RuleBuilder({
  groups,
  values,
  onGroups,
  pickCollections,
}: {
  groups: RuleGroup[];
  values: Values | null;
  onGroups: (groups: RuleGroup[]) => void;
  pickCollections: (selected: string[]) => Promise<Picked>;
}) {
  const id = useId();
  const setGroup = (index: number, group: RuleGroup | null) =>
    onGroups(group ? groups.map((item, i) => (i === index ? group : item)) : groups.filter((_, i) => i !== index));

  return (
    <div className="pvrb">
      {groups.map((group, gi) => {
        const used = new Set(group.conditions.map((condition) => condition.field));
        const free = RULE_FIELDS.filter((field) => !used.has(field.value));
        const setCondition = (ci: number, condition: RuleCondition | null) => {
          const conditions = condition ? group.conditions.map((item, i) => (i === ci ? condition : item)) : group.conditions.filter((_, i) => i !== ci);
          // The last condition of a group gone: the group goes too (one group always stays).
          setGroup(gi, conditions.length || groups.length === 1 ? { conditions: conditions.length ? conditions : [emptyCondition()] } : null);
        };
        const menu = `${id}-add-${gi}`.replace(/:/g, "");
        return (
          <Fragment key={gi}>
            {gi > 0 && (
              <div className="pvrb__or" role="separator">
                <span>or</span>
              </div>
            )}
            <div className="pvrb__group" role="group" aria-label={groups.length > 1 ? `Group ${gi + 1}` : "Conditions"}>
              {groups.length > 1 && (
                <div className="pvrb__ghead">
                  <span>Group {gi + 1}: products that match all of these</span>
                  <s-button variant="tertiary" icon="delete" accessibilityLabel={`Remove group ${gi + 1}`} onClick={() => setGroup(gi, null)} />
                </div>
              )}
              {group.conditions.map((condition, ci) => (
                <Fragment key={`${ci}-${condition.field}`}>
                  {ci > 0 && <span className="pvrb__and">and</span>}
                  <Condition
                    condition={condition}
                    fields={RULE_FIELDS.filter((field) => field.value === condition.field || !used.has(field.value))}
                    values={values}
                    removable={group.conditions.length > 1 || groups.length > 1}
                    onChange={(next) => setCondition(ci, next)}
                    pickCollections={pickCollections}
                  />
                </Fragment>
              ))}
              {free.length > 0 && (
                <div className="pvrb__add">
                  <s-button variant="tertiary" icon="plus" commandFor={menu}>
                    Add condition
                  </s-button>
                  <s-menu id={menu} accessibilityLabel="Add a condition">
                    {free.map((field) => (
                      <s-button key={field.value} onClick={() => setGroup(gi, { conditions: [...group.conditions, emptyCondition(field.value)] })}>
                        {field.label}
                      </s-button>
                    ))}
                  </s-menu>
                </div>
              )}
            </div>
          </Fragment>
        );
      })}
      {groups.length < 10 && (
        <s-stack direction="inline">
          <s-button icon="plus" onClick={() => onGroups([...groups, { conditions: [emptyCondition()] }])}>
            Or match another group
          </s-button>
        </s-stack>
      )}
    </div>
  );
}

function Condition({
  condition,
  fields,
  values,
  removable,
  onChange,
  pickCollections,
}: {
  condition: RuleCondition;
  fields: typeof RULE_FIELDS;
  values: Values | null;
  removable: boolean;
  onChange: (next: RuleCondition | null) => void;
  pickCollections: (selected: string[]) => Promise<Picked>;
}) {
  const { field } = condition;
  const ops = OPS[field];
  // "has all of" with one value is the same as "any of": shown as picked, saved as "any".
  const op = condition.op === "all" && !canHaveAll(field) ? "any" : condition.op;
  const setValues = (list: RuleValue[]) => onChange({ ...condition, values: list });
  const remove = (value: string) => setValues(condition.values.filter((item) => item.value !== value));
  const add = (value: string) => {
    const text = value.trim();
    if (!text || condition.values.some((item) => item.value.toLowerCase() === text.toLowerCase())) return;
    setValues([...condition.values, { value: text }]);
  };
  const pick = async () => {
    const picked = await pickCollections(condition.values.map((item) => item.value));
    if (picked) setValues(picked.map((item) => ({ value: item.id, label: item.title })));
  };
  const options = field === "collection" ? [] : (values?.[field] ?? []).filter((option) => !condition.values.some((item) => item.value.toLowerCase() === option.toLowerCase()));
  const name = fieldLabel(field).toLowerCase();

  return (
    <div className="pvrb__cond">
      <div className="pvrb__line">
        <PolarisSelect
          label="Field"
          hideLabel
          value={field}
          options={fields.map((item) => ({ value: item.value, label: item.label }))}
          onValue={(next) => onChange(emptyCondition(next as RuleField))}
        />
        <PolarisSelect label="Condition" hideLabel value={op} options={ops} onValue={(next) => onChange({ ...condition, op: next as RuleOp })} />
        {removable ? (
          <s-button variant="tertiary" icon="delete" accessibilityLabel={`Remove the ${name} condition`} onClick={() => onChange(null)} />
        ) : (
          <span />
        )}
      </div>
      <div className="pvrb__values">
        {condition.values.map((item) => (
          <span className="pvpe__chip" key={item.value}>
            <span>{field === "collection" ? item.label || `Collection ${item.value}` : item.value}</span>
            <s-button variant="tertiary" icon="x" accessibilityLabel={`Remove ${item.label || item.value}`} onClick={() => remove(item.value)} />
          </span>
        ))}
        {field === "collection" ? (
          <s-button icon="collection" onClick={() => void pick()}>
            {condition.values.length ? "Change collections" : "Pick collections"}
          </s-button>
        ) : (
          <div className="pvrb__search">
            <SearchSelect
              key={condition.values.length}
              label={`Add a ${name}`}
              noun={name}
              value=""
              options={options}
              // Shopify lists 250 at most: past that, a typed one counts too.
              allowOther={!values?.[field].length || values[field].length >= 250}
              placeholder={condition.values.length ? `Add another ${name}` : `Search or pick a ${name}`}
              onValue={add}
            />
          </div>
        )}
      </div>
      {op === "all" && condition.values.length === 1 && <p className="pvrb__hint">Add another {name}: products must have all of them.</p>}
    </div>
  );
}
