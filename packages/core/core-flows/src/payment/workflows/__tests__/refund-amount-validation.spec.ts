import { createContainer } from "@medusajs/framework/awilix"
import {
  createWorkflow,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk"
import { validateRefundPaymentExceedsCapturedAmountStep } from "../refund-payment"
import { validatePaymentsRefundStep } from "../refund-payments"

const makePayment = (captured: string, refunded: string[] = []) =>
  ({
    id: "pay_1",
    currency_code: "eur",
    captures: [{ raw_amount: { value: captured } }],
    refunds: refunded.map((value) => ({ raw_amount: { value } })),
  }) as any

const runSingle = async (payment: any, refundAmount: number) => {
  const workflow = createWorkflow(
    `validate-refund-single-${Math.random()}`,
    () => {
      return new WorkflowResponse(
        validateRefundPaymentExceedsCapturedAmountStep({
          payment,
          refundAmount,
        })
      )
    }
  )

  const { errors } = await workflow(createContainer() as any).run({
    input: {},
    throwOnError: false,
  })

  return errors
}

const runMany = async (payment: any, amount: number) => {
  const workflow = createWorkflow(
    `validate-refund-many-${Math.random()}`,
    () => {
      return new WorkflowResponse(
        validatePaymentsRefundStep({
          payments: [payment],
          input: [{ payment_id: payment.id, amount }],
        })
      )
    }
  )

  const { errors } = await workflow(createContainer() as any).run({
    input: {},
    throwOnError: false,
  })

  return errors
}

describe.each([
  [
    "validateRefundPaymentExceedsCapturedAmountStep",
    runSingle,
    "You are not allowed to refund more than the captured amount",
  ],
  [
    "validatePaymentsRefundStep",
    runMany,
    "is trying to refund amount greater than the refundable amount",
  ],
])("%s", (_, run, message) => {
  it("rejects a refund one minor unit above the captured amount", async () => {
    const errors = await run(makePayment("10"), 10.01)

    expect(errors).toHaveLength(1)
    expect(errors[0].error.message).toContain(message)
  })

  it("rejects a refund that brings the refunded total one minor unit above the captured amount", async () => {
    const errors = await run(makePayment("10", ["4"]), 6.01)

    expect(errors).toHaveLength(1)
    expect(errors[0].error.message).toContain(message)
  })

  it("allows refunding the full captured amount", async () => {
    const errors = await run(makePayment("10"), 10)

    expect(errors).toHaveLength(0)
  })

  it("allows refunding the rounded amount of a capture with sub-unit precision", async () => {
    const errors = await run(makePayment("87.957975"), 87.96)

    expect(errors).toHaveLength(0)
  })
})
