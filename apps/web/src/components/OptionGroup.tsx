import type { OptionGroup as OptionGroupData } from '../api/restaurants';
import { formatCents } from '../lib/money';

interface Props {
  group: OptionGroupData;
  selectedIds: string[];
  invalid: boolean;
  onToggle: (choiceId: string) => void;
}

/** One fieldset of choices: radios for a single choice, checkboxes for several. */
export function OptionGroup({ group, selectedIds, invalid, onToggle }: Props) {
  const hintId = `hint-${group.id}`;
  const errorId = `error-${group.id}`;
  const type = group.allowMultiple ? 'checkbox' : 'radio';
  return (
    <fieldset
      className="opt-group"
      data-invalid={invalid}
      aria-describedby={invalid ? `${hintId} ${errorId}` : hintId}
    >
      <legend>{group.name}</legend>
      <div className="opt-head">
        {group.isRequired ? (
          <span className="badge badge-warning">Required</span>
        ) : (
          <span className="badge badge-info">Optional</span>
        )}
        <span className="field-hint" id={hintId}>
          {group.allowMultiple ? 'Choose any' : 'Choose one'}
        </span>
      </div>
      <ul className="opt-list">
        {group.choices.map((choice) => (
          <li key={choice.id}>
            <label className="opt-row">
              <input
                className={type}
                type={type}
                name={group.id}
                value={choice.id}
                checked={selectedIds.includes(choice.id)}
                onChange={() => onToggle(choice.id)}
              />
              <span className="grow">
                {choice.name}
                {choice.detail && <span className="text-muted text-sm"> ({choice.detail})</span>}
              </span>
              <span className="add">
                {choice.priceAddCents > 0 ? `+${formatCents(choice.priceAddCents)}` : 'No extra charge'}
              </span>
            </label>
          </li>
        ))}
      </ul>
      {invalid && (
        <p className="field-error" role="alert" id={errorId}>
          {`${group.name} is required. Choose a ${group.name.toLowerCase()} to continue.`}
        </p>
      )}
    </fieldset>
  );
}
