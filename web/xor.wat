(module
  (memory (export "memory") 1)
  ;; Key in bytes 0..31, payload starts at byte 32. Caller pads the last lane.
  (func (export "mask") (param $end i32)
    (local $i i32)
    (local.set $i (i32.const 32))
    (loop $next
      (v128.store (local.get $i)
        (v128.xor (v128.load (local.get $i))
          (v128.load (i32.and (local.get $i) (i32.const 31)))))
      (local.set $i (i32.add (local.get $i) (i32.const 16)))
      (br_if $next (i32.lt_u (local.get $i) (local.get $end)))
    )
  )
)
