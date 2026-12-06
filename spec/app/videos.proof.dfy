lemma NextVideoFold(v: Videos, xs: seq<string>, r: OrderCursor)
  requires forall x :: x in xs ==> x in order(v)
  requires r.passed ==> v.current in order(v)
  requires r.next != "" ==> r.next in order(v) && r.passed
  ensures Std.Collections.Seq.FoldLeft((r: OrderCursor, id: string) => (if (r.next != "") then r else (if r.passed then OrderCursor(true, id) else OrderCursor((id == v.current), ""))), r, xs).passed ==> v.current in order(v)
  ensures Std.Collections.Seq.FoldLeft((r: OrderCursor, id: string) => (if (r.next != "") then r else (if r.passed then OrderCursor(true, id) else OrderCursor((id == v.current), ""))), r, xs).next != "" ==> Std.Collections.Seq.FoldLeft((r: OrderCursor, id: string) => (if (r.next != "") then r else (if r.passed then OrderCursor(true, id) else OrderCursor((id == v.current), ""))), r, xs).next in order(v) && Std.Collections.Seq.FoldLeft((r: OrderCursor, id: string) => (if (r.next != "") then r else (if r.passed then OrderCursor(true, id) else OrderCursor((id == v.current), ""))), r, xs).passed
  decreases |xs|
{
  if |xs| > 0 {
    assert xs[0] in xs;
    NextVideoFold(v, xs[1..], (if (r.next != "") then r else (if r.passed then OrderCursor(true, xs[0]) else OrderCursor((xs[0] == v.current), ""))));
  }
}

lemma OrderHasVideo(v: Videos, id: string)
  requires id in order(v)
  ensures hasVideo(v, id)
{
  if !(id in v.clips) {
    var shown := seq(|v.shows|, i_map requires 0 <= i_map < |v.shows| => var s := v.shows[i_map]; s.id);
    assert order(v) == v.clips + shown;
    var k :| 0 <= k < |shown| && shown[k] == id;
    assert v.shows[k] in v.shows && v.shows[k].id == id;
  }
}

lemma lawNextIsAnotherVideoThatComesAfter_ensures(v: Videos)
  ensures (lawNextIsAnotherVideoThatComesAfter(v) == true)
{
  NextVideoFold(v, order(v), noOrderCursor);
  if nextVideo(v) != "" {
    OrderHasVideo(v, nextVideo(v));
  }
}
