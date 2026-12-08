"use client";
import {useRouter} from "next/navigation";
import PersianDatePicker from "../shared/PersianDatePicker";
export default function ReportCalendar({day,current}:{day:string;current:string}){const router=useRouter();return <PersianDatePicker day={day} current={current} onPick={value=>router.push("/tasks?day="+value,{scroll:false})}/ >}
