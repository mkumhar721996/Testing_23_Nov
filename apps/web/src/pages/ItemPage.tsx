import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import { NotFoundError, getItem, type MenuItemDetail } from '../api/restaurants';
import ComingSoonToast, { useComingSoon } from '../components/ComingSoonToast';
import { Icon } from '../components/Icon';
import { ItemTotal } from '../components/ItemTotal';
import { OptionGroup } from '../components/OptionGroup';
import { itemTotalCents, missingRequiredGroups, type Selection } from '../lib/itemTotal';
import { formatCents } from '../lib/money';

type State =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'not-found' }
  | { status: 'ready'; item: MenuItemDetail };

export default function ItemPage() {
  const { id = '', itemId = '' } = useParams();
  const navigate = useNavigate();
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<Selection>({});
  const [attempted, setAttempted] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const toast = useComingSoon();

  // Fetched on every mount and retry, never cached, so an updated item shows at once.
  useEffect(() => {
    let current = true;
    setState({ status: 'loading' });
    setSelected({});
    setAttempted(false);
    getItem(id, itemId)
      .then((item) => current && setState({ status: 'ready', item }))
      .catch((error) => current && setState({ status: error instanceof NotFoundError ? 'not-found' : 'error' }));
    return () => {
      current = false;
    };
  }, [id, itemId, attempt]);

  const backToMenu = () => navigate(`/restaurants/${encodeURIComponent(id)}`);

  if (state.status === 'loading') {
    return (
      <div className="page">
        <header className="page-header">
          <h1 className="page-title">Item details</h1>
        </header>
        <div className="page-body">
          <div className="item-layout" role="status" aria-label="Loading item details">
            <div className="stack">
              <div className="skeleton item-photo" />
              <div className="skeleton" style={{ height: 'var(--space-7)' }} />
            </div>
            <div className="stack">
              <div className="skeleton" style={{ height: 'var(--space-10)' }} />
              <div className="skeleton" style={{ height: 'var(--space-10)' }} />
              <div className="skeleton" style={{ height: 'var(--space-7)' }} />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (state.status === 'not-found') {
    return (
      <div className="page">
        <div className="empty-state">
          <Icon name="flag" size="lg" />
          <h2 className="text-xl">We couldn't find that item</h2>
          <p className="text-muted">It may have been removed. Go back and pick another item.</p>
          <button className="btn btn-secondary" type="button" onClick={backToMenu}>
            Back to menu
          </button>
        </div>
      </div>
    );
  }

  if (state.status === 'error') {
    return (
      <div className="page">
        <div className="page-body stack">
          <div className="alert alert-danger" role="alert">
            <div>
              <strong>We couldn't load this item.</strong>
              <p>Something went wrong on our side. Try again, or go back to the menu and open the item once more.</p>
            </div>
            <button className="btn btn-secondary" type="button" onClick={() => setAttempt((n) => n + 1)}>
              Try again
            </button>
          </div>
        </div>
      </div>
    );
  }

  const { item } = state;
  const missingIds = new Set(missingRequiredGroups(item.optionGroups, selected).map((g) => g.id));

  const toggle = (groupId: string, choiceId: string, allowMultiple: boolean) =>
    setSelected((prev) => {
      const current = prev[groupId] ?? [];
      if (!allowMultiple) return { ...prev, [groupId]: [choiceId] };
      return {
        ...prev,
        [groupId]: current.includes(choiceId) ? current.filter((c) => c !== choiceId) : [...current, choiceId],
      };
    });

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const missing = missingRequiredGroups(item.optionGroups, selected);
    if (missing.length > 0) {
      setAttempted(true);
      formRef.current?.querySelector<HTMLInputElement>(`input[name="${CSS.escape(missing[0].id)}"]`)?.focus();
      return;
    }
    toast.show('Adding to the cart');
  };

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1 className="page-title">Item details</h1>
          <p className="text-muted">
            <button className="btn btn-ghost btn-sm" type="button" onClick={backToMenu}>
              {`Back to ${item.restaurantName} menu`}
            </button>
          </p>
        </div>
      </header>

      <div className="page-body">
        <div className="item-layout">
          <div className="stack">
            <div className="item-photo" role="img" aria-label={`Photo of ${item.name} not added yet`}>
              <Icon name="store" size="lg" />
            </div>
            <div className="card item-summary">
              <p className="text-sm text-muted">{item.restaurantName}</p>
              <h2>{item.name}</h2>
              {item.description && <p className="text-muted">{item.description}</p>}
              <div className="rest-meta">
                <span className="menu-item-price">{formatCents(item.priceCents)}</span>
                {item.isAvailable ? (
                  <span className="badge badge-success">Available</span>
                ) : (
                  <span className="badge badge-warning">Unavailable</span>
                )}
              </div>
            </div>
          </div>

          <form className="stack" noValidate ref={formRef} onSubmit={onSubmit}>
            {item.optionGroups.map((group) => (
              <OptionGroup
                key={group.id}
                group={group}
                selectedIds={selected[group.id] ?? []}
                invalid={attempted && missingIds.has(group.id)}
                onToggle={(choiceId) => toggle(group.id, choiceId, group.allowMultiple)}
              />
            ))}
            <ItemTotal
              itemName={item.name}
              basePriceCents={item.priceCents}
              groups={item.optionGroups}
              selected={selected}
              totalCents={itemTotalCents(item.priceCents, item.optionGroups, selected)}
            />
          </form>
        </div>
      </div>
      <ComingSoonToast message={toast.message} onDismiss={toast.dismiss} />
    </div>
  );
}
