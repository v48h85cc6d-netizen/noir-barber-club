#!/usr/bin/env bash
# Two customers press "Book" for the same barber and time at the same moment (separate connections).
# Exactly one booking may succeed. Uses the throwaway database started by run.sh (PGHOST is set).
set -euo pipefail
q() { psql -h "$PGHOST" -U postgres -d postgres -X -q -tA -v ON_ERROR_STOP=1 "$@"; }
slot="$(q -c "select test.at(test.next_weekday(6), '16:00')")"
before="$(q -c "select count(*) from public.appointments where barber_id = 'yusuf' and starts_at = '$slot' and status <> 'cancelled'")"
for i in $(seq 1 8); do
  ( q -c "select test.anon('192.0.2.$i'); select count(*) from public.create_booking('yusuf', array['fade-haircut'], '$slot', 'Racer', 'Number', '+389 70 900 00$i')" \
      >/dev/null 2>"$PGHOST/race.$i" && echo ok >"$PGHOST/race.$i.ok" ) &
done
wait
ok="$(ls "$PGHOST"/race.*.ok 2>/dev/null | wc -l)"
taken="$(grep -l 'slot_taken' "$PGHOST"/race.? 2>/dev/null | wc -l)"
after="$(q -c "select count(*) from public.appointments where barber_id = 'yusuf' and starts_at = '$slot' and status <> 'cancelled'")"
if [ "$before" = 0 ] && [ "$ok" = 1 ] && [ "$taken" = 7 ] && [ "$after" = 1 ]; then
  echo "  ok - 8 simultaneous bookings of the same slot: 1 succeeded, 7 got slot_taken, 1 appointment stored"
else
  echo "FAIL: race — before=$before succeeded=$ok slot_taken=$taken stored=$after"; cat "$PGHOST"/race.? ; exit 1
fi
